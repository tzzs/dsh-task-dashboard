/**
 * Durable Task Watch configuration: watched repositories and the claim audit.
 * It stores no GitHub payloads, only the repository list, the seen-issue
 * watermark, and one audit row per session the plugin started for an issue or
 * PR. Every write is atomic; a corrupt file reads as empty.
 */

import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { LIMITS, WATCH_RECORD_VERSION } from '../constants.js'
import { defaultSummaryPath } from '../persistence.js'
import { cleanText } from '../redact.js'

const REPO_ID = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const SESSION_ID = /^[A-Za-z0-9._:-]{1,200}$/

/** Default watch file beside the summary store. */
export function defaultWatchPath(env = process.env) {
  return join(dirname(defaultSummaryPath(env)), 'watch.json')
}

function text(value, maximum) {
  return cleanText(value, maximum, { oneLine: true })
}

function validPath(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 500) return ''
  if (/[\u0000-\u001f]/.test(trimmed)) return ''
  return trimmed
}

function validRepoId(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim().toLowerCase()
  return REPO_ID.test(trimmed) && trimmed.length <= 200 ? trimmed : ''
}

function validSessionId(value) {
  return typeof value === 'string' && SESSION_ID.test(value) ? value : ''
}

function validNumber(value) {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 && number <= 999999 ? number : null
}

function validTime(value) {
  const time = Number(value)
  return Number.isFinite(time) && time > 0 ? time : 0
}

function sanitizeClaim(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const repoId = validRepoId(value.repoId)
  const number = validNumber(value.number)
  const sessionId = validSessionId(value.sessionId)
  const kind = value.kind === 'pr' ? 'pr' : value.kind === 'issue' ? 'issue' : null
  if (repoId.length === 0 || number === null || sessionId.length === 0 || kind === null) return null
  return {
    repoId,
    kind,
    number,
    sessionId,
    trigger: value.trigger === 'auto' ? 'auto' : 'manual',
    mode: value.mode === 'review' || value.mode === 'fix' ? value.mode : 'work',
    title: text(value.title, LIMITS.watchTitleChars),
    at: validTime(value.at),
  }
}

function sanitizeRepo(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const id = validRepoId(value.id)
  if (id.length === 0) return null
  const [owner, name] = id.split('/')
  const seen = Array.isArray(value.seenIssues)
    ? [...new Set(value.seenIssues.map(validNumber).filter((number) => number !== null))]
      .sort((left, right) => left - right)
      .slice(-LIMITS.watchMaxSeen)
    : []
  return {
    id,
    owner: text(value.owner, 100) || owner,
    name: text(value.name, 100) || name,
    path: validPath(value.path),
    autoClaim: value.autoClaim === true,
    addedAt: validTime(value.addedAt),
    seenInitialized: value.seenInitialized === true,
    seenIssues: seen,
  }
}

function normalizeDocument(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || value.version !== WATCH_RECORD_VERSION) {
    return { repos: [], claims: [], settings: { projectRoot: null } }
  }
  const repos = []
  const byId = new Set()
  if (Array.isArray(value.repos)) {
    for (const raw of value.repos) {
      const repo = sanitizeRepo(raw)
      if (repo === null || byId.has(repo.id) || repos.length >= LIMITS.watchMaxRepos) continue
      byId.add(repo.id)
      repos.push(repo)
    }
  }
  const claims = []
  if (Array.isArray(value.claims)) {
    for (const raw of value.claims) {
      const claim = sanitizeClaim(raw)
      if (claim !== null) claims.push(claim)
      if (claims.length >= LIMITS.watchMaxClaims) break
    }
  }
  claims.sort((left, right) => right.at - left.at)
  const settings = {
    projectRoot: validPath(value.settings?.projectRoot) || null,
  }
  return { repos, claims, settings }
}

/**
 * @param options.filePath - absolute JSON path; defaults beside summaries.
 * @param options.now - clock, injectable for tests.
 * @param options.logger - object with `warn`.
 */
export function createWatchStore({
  filePath = null,
  env = process.env,
  now = Date.now,
  logger = console,
} = {}) {
  if (filePath === null) {
    const inTest = typeof env.NODE_TEST_CONTEXT === 'string' && env.NODE_TEST_CONTEXT.length > 0
    if (inTest && (typeof env.DSH_HOME !== 'string' || env.DSH_HOME.trim().length === 0)) {
      throw new Error('watch-store: tests must pass filePath or set an isolated DSH_HOME')
    }
    filePath = defaultWatchPath(env)
  }
  let repos = []
  let claims = []
  let settings = { projectRoot: null }
  let loaded = false
  let loading = null
  let chain = Promise.resolve()
  let counter = 0

  async function readDocument() {
    try {
      const text = await readFile(filePath, 'utf8')
      return normalizeDocument(JSON.parse(text))
    } catch (error) {
      if (error?.code !== 'ENOENT') logger.warn?.(`task-dashboard: watch store read failed (${error?.code ?? 'unknown'})`)
      return { repos: [], claims: [], settings: { projectRoot: null } }
    }
  }

  async function load() {
    if (loaded) return
    if (loading !== null) {
      await loading
      return
    }
    loading = (async () => {
      const document = await readDocument()
      repos = document.repos
      claims = document.claims
      settings = document.settings
      loaded = true
    })()
    try {
      await loading
    } finally {
      loading = null
    }
  }

  function snapshotDocument() {
    return {
      version: WATCH_RECORD_VERSION,
      updatedAt: now(),
      repos,
      claims,
      settings,
    }
  }

  async function writeDocument(document) {
    await mkdir(dirname(filePath), { recursive: true, mode: 0o700 })
    const temporary = `${filePath}.${process.pid}.${counter += 1}.tmp`
    try {
      await writeFile(temporary, `${JSON.stringify(document)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, filePath)
    } catch (error) {
      try {
        await unlink(temporary)
      } catch {
        // The write may have failed before the temporary existed.
      }
      logger.warn?.(`task-dashboard: watch store write failed (${error?.code ?? 'unknown'})`)
      throw error
    }
  }

  async function saveNow() {
    await writeDocument(snapshotDocument())
  }

  function enqueue(operation) {
    const run = () => operation()
    chain = chain.then(run, run)
    return chain
  }

  function enqueueSave() {
    return enqueue(saveNow)
  }

  /** Save failures must not take the in-memory state down with them. */
  async function saveQuietly() {
    try {
      await enqueueSave()
      return true
    } catch {
      return false
    }
  }

  /**
   * Read the current file as the base for the next write. Several DSH hosts can
   * share one home; writing a stale in-memory snapshot would drop another
   * process's repository, claim, or project root. A missing file is an empty
   * document; an unreadable file aborts the write instead of wiping it.
   */
  async function freshDocument() {
    await load()
    let content
    try {
      content = await readFile(filePath, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return normalizeDocument(null)
      throw error
    }
    try {
      return normalizeDocument(JSON.parse(content))
    } catch {
      return normalizeDocument(null)
    }
  }

  /**
   * Serialize one read-modify-write. `apply` mutates the fresh document and
   * returns `{ value }`; `{ abort: true, value }` leaves the file untouched.
   */
  function mutate(apply) {
    return enqueue(async () => {
      const document = await freshDocument()
      const outcome = apply(document) ?? {}
      if (outcome.abort === true) return outcome.value
      // Commit memory only after the file write succeeds: a rejected save must
      // not leave the UI or the next claim using a value that was not stored.
      await writeDocument({
        version: WATCH_RECORD_VERSION,
        updatedAt: now(),
        repos: document.repos,
        claims: document.claims,
        settings: document.settings,
      })
      repos = document.repos
      claims = document.claims
      settings = document.settings
      return outcome.value
    })
  }

  async function init() {
    await load()
    return { repos: repos.map((repo) => ({ ...repo, seenIssues: [...repo.seenIssues] })), claims: claims.map((claim) => ({ ...claim })) }
  }

  /** Add one repository against the freshest document on disk. */
  async function addRepo({ repo, path = '', autoClaim = false }) {
    return mutate((document) => {
      const id = validRepoId(repo)
      if (id.length === 0) return { abort: true, value: { ok: false, error: 'invalid-repo' } }
      if (document.repos.some((entry) => entry.id === id)) {
        return { abort: true, value: { ok: false, error: 'already-watched' } }
      }
      if (document.repos.length >= LIMITS.watchMaxRepos) {
        return { abort: true, value: { ok: false, error: 'too-many-repos' } }
      }
      const raw = String(repo).trim().split('/')
      const owner = text(raw[0], 100) || id.split('/')[0]
      const name = text(raw[1], 100) || id.split('/')[1]
      const record = {
        id,
        owner,
        name,
        path: validPath(path),
        autoClaim: autoClaim === true,
        addedAt: now(),
        seenInitialized: false,
        seenIssues: [],
      }
      document.repos = [...document.repos, record]
      return { value: { ok: true, repo: { ...record } } }
    })
  }

  /** Remove a repository; claim audit rows stay for accountability. */
  async function removeRepo(repoId) {
    return mutate((document) => {
      const id = validRepoId(repoId)
      const next = document.repos.filter((repo) => repo.id !== id)
      if (next.length === document.repos.length) {
        return { abort: true, value: { ok: false, error: 'not-found' } }
      }
      document.repos = next
      return { value: { ok: true } }
    })
  }

  /** Update the local path or the auto-claim switch. */
  async function updateRepo(repoId, patch = {}) {
    return mutate((document) => {
      const id = validRepoId(repoId)
      const index = document.repos.findIndex((repo) => repo.id === id)
      if (index < 0) return { abort: true, value: { ok: false, error: 'not-found' } }
      const next = { ...document.repos[index] }
      if (Object.hasOwn(patch, 'path')) next.path = validPath(patch.path)
      if (Object.hasOwn(patch, 'autoClaim')) next.autoClaim = patch.autoClaim === true
      document.repos = document.repos.map((repo, position) => (position === index ? next : repo))
      return { value: { ok: true, repo: { ...next } } }
    })
  }

  /** Merge new issue numbers into the per-repo watermark, bounded and sorted. */
  async function markSeen(repoId, numbers) {
    return mutate((document) => {
      const id = validRepoId(repoId)
      const index = document.repos.findIndex((repo) => repo.id === id)
      if (index < 0) return { abort: true, value: { ok: false, error: 'not-found' } }
      const current = document.repos[index]
      const merged = new Set(current.seenIssues)
      for (const raw of Array.isArray(numbers) ? numbers : []) {
        const number = validNumber(raw)
        if (number !== null) merged.add(number)
      }
      const seenIssues = [...merged].sort((left, right) => left - right).slice(-LIMITS.watchMaxSeen)
      const next = { ...current, seenInitialized: true, seenIssues }
      document.repos = document.repos.map((repo, position) => (position === index ? next : repo))
      return { value: { ok: true, repo: { ...next } } }
    })
  }

  /** Append one successful claim and keep newest-first, bounded. */
  async function recordClaim(value) {
    return mutate((document) => {
      const claim = sanitizeClaim(value)
      if (claim === null) return { abort: true, value: { ok: false, error: 'invalid-claim' } }
      document.claims = [claim, ...document.claims].slice(0, LIMITS.watchMaxClaims)
      return { value: { ok: true, claim } }
    })
  }

  function reposList() {
    return repos.map((repo) => ({ ...repo, seenIssues: [...repo.seenIssues] }))
  }

  function claimsList() {
    return claims.map((claim) => ({ ...claim }))
  }

  function currentSettings() {
    return { projectRoot: settings.projectRoot }
  }

  async function updateSettings(patch = {}) {
    return mutate((document) => {
      if (Object.hasOwn(patch, 'projectRoot')) {
        document.settings = { ...document.settings, projectRoot: validPath(patch.projectRoot) || null }
      }
      return { value: { ok: true, settings: { projectRoot: document.settings.projectRoot } } }
    })
  }

  function latestClaim(repoId, kind, number) {
    const id = validRepoId(repoId)
    return claims.find((claim) => claim.repoId === id && claim.kind === kind && claim.number === Number(number)) ?? null
  }

  function claimForSession(sessionId) {
    return claims.find((claim) => claim.sessionId === sessionId) ?? null
  }

  async function flush() {
    await chain
  }

  function document() {
    return snapshotDocument()
  }

  return {
    init,
    saveQuietly,
    addRepo,
    removeRepo,
    updateRepo,
    markSeen,
    recordClaim,
    repos: reposList,
    claims: claimsList,
    latestClaim,
    claimForSession,
    settings: currentSettings,
    updateSettings,
    flush,
    document,
    filePath,
  }
}
