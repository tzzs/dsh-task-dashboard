/**
 * Small plugin-owned summary store. It keeps only the current and previous
 * summary per session, never event logs or tool output, and writes atomically
 * so a crash cannot leave a half document. A missing or corrupt file is
 * treated as an empty store.
 */

import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { LIMITS, SUMMARY_RECORD_VERSION } from './constants.js'
import { sanitizeSummary } from './summary/parse.js'

function expandHome(path) {
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

/** Resolve the DSH home the same way the Host does. */
export function resolveDshHome(env = process.env) {
  const configured = typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim().length > 0
    ? env.DSH_HOME.trim()
    : undefined
  return configured === undefined ? join(homedir(), '.dsh') : resolve(expandHome(configured))
}

/** Default summary file under the DSH home. */
export function defaultSummaryPath(env = process.env) {
  return join(resolveDshHome(env), 'task-dashboard', 'summaries.json')
}

/**
 * Carry a pre-rename `task-board` data directory over to `task-dashboard`.
 *
 * The bundle id, HTTP routes, and data directory moved together in the rename,
 * so an existing install would otherwise start with an empty board and lose its
 * summaries and watch settings. Renaming the directory keeps that history. A
 * failure is not fatal: the board just starts empty, which is what an upgrade
 * would have looked like without this step.
 */
export async function migrateLegacyDataDir(env = process.env, logger = undefined) {
  const home = resolveDshHome(env)
  const legacy = join(home, 'task-board')
  const current = join(home, 'task-dashboard')
  try {
    const [legacyStat, currentStat] = await Promise.all([
      stat(legacy).catch(() => null),
      stat(current).catch(() => null),
    ])
    if (legacyStat?.isDirectory() !== true) return false
    // Never clobber a directory an upgraded install has already written to.
    if (currentStat !== null) return false
    await rename(legacy, current)
    return true
  } catch (error) {
    logger?.warn?.(`task-dashboard: legacy data migration failed (${error?.code ?? 'unknown'})`)
    return false
  }
}

function sanitizeRecord(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const current = sanitizeSummary(value.current)
  if (current === null) return null
  const previous = sanitizeSummary(value.previous)
  const updatedAt = Number(value.updatedAt)
  return {
    current,
    previous,
    updatedAt: Number.isFinite(updatedAt) && updatedAt >= 0 ? updatedAt : current.generatedAt,
  }
}

function normalizeDocument(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return new Map()
  if (value.version !== SUMMARY_RECORD_VERSION) return new Map()
  const summaries = value.summaries
  if (summaries === null || typeof summaries !== 'object' || Array.isArray(summaries)) return new Map()
  const records = new Map()
  for (const [sessionId, raw] of Object.entries(summaries)) {
    if (typeof sessionId !== 'string' || sessionId.length === 0 || sessionId.length > 200) continue
    const record = sanitizeRecord(raw)
    if (record !== null) records.set(sessionId, record)
  }
  return records
}

/**
 * @param options.filePath - absolute JSON file path.
 * @param options.now - clock, injectable for tests.
 * @param options.logger - object with a `warn` method.
 * @param options.maxSessions - retained record cap.
 */
export function createSummaryPersistence({
  filePath = defaultSummaryPath(),
  now = Date.now,
  logger = console,
  maxSessions = LIMITS.persistMaxSessions,
} = {}) {
  let records = new Map()
  let removed = new Set()
  let loaded = false
  let chain = Promise.resolve()
  let counter = 0

  async function readDocument() {
    try {
      const text = await readFile(filePath, 'utf8')
      return normalizeDocument(JSON.parse(text))
    } catch (error) {
      if (error?.code !== 'ENOENT') logger.warn?.(`task-dashboard: summary store read failed (${error?.code ?? 'unknown'})`)
      return new Map()
    }
  }

  async function load() {
    if (loaded) return records
    records = await readDocument()
    loaded = true
    return records
  }

  function trimmed() {
    const ordered = [...records.entries()].sort((left, right) => right[1].updatedAt - left[1].updatedAt)
    return new Map(ordered.slice(0, maxSessions))
  }

  async function saveNow() {
    const disk = await readDocument()
    for (const [sessionId, record] of records) {
      const existing = disk.get(sessionId)
      if (existing === undefined || record.updatedAt >= existing.updatedAt) disk.set(sessionId, record)
    }
    for (const sessionId of removed) disk.delete(sessionId)
    records = new Map([...disk.entries()].sort((left, right) => right[1].updatedAt - left[1].updatedAt).slice(0, maxSessions))
    const document = {
      version: SUMMARY_RECORD_VERSION,
      updatedAt: now(),
      summaries: Object.fromEntries(records),
    }
    await mkdir(dirname(filePath), { recursive: true, mode: 0o700 })
    const temporary = `${filePath}.${process.pid}.${counter += 1}.tmp`
    try {
      await writeFile(temporary, `${JSON.stringify(document)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, filePath)
      removed = new Set()
    } catch (error) {
      try {
        await unlink(temporary)
      } catch {
        // The temporary may never have been created.
      }
      logger.warn?.(`task-dashboard: summary store write failed (${error?.code ?? 'unknown'})`)
    }
  }

  function enqueueSave() {
    chain = chain.then(saveNow, saveNow)
    return chain
  }

  /** Load the file once; callers get a sessionId -> record map. */
  async function init() {
    await load()
    return records
  }

  /** Persist one successful summary. Resolves after the atomic write. */
  async function record(sessionId, current, previous) {
    if (typeof sessionId !== 'string' || sessionId.length === 0) return
    const cleanCurrent = sanitizeSummary(current)
    if (cleanCurrent === null) return
    const cleanPrevious = sanitizeSummary(previous)
    records.set(sessionId, { current: cleanCurrent, previous: cleanPrevious, updatedAt: now() })
    removed.delete(sessionId)
    await enqueueSave()
  }

  async function remove(sessionId) {
    if (!records.delete(sessionId)) return
    removed.add(sessionId)
    await enqueueSave()
  }

  async function flush() {
    await chain
  }

  return {
    init,
    record,
    remove,
    flush,
    records: () => records,
    dispose: flush,
  }
}
