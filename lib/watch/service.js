/**
 * Task Watch service: per-repository gh cache, timed and manual refresh,
 * per-repo failure isolation, auto-claim with a durable audit, and the read
 * model the client polls. GitHub read failures never remove the last good
 * rows; a failed repo is retried on its own.
 */

import { LIMITS } from '../constants.js'
import { cleanText } from '../redact.js'
import { classifyFailure } from './failure.js'
import { normalizeIssues, normalizePrs } from './parse.js'
import { validateProjectRoot as validateRootPath } from './settings.js'

function emptyRuntime() {
  return {
    connection: 'loading',
    error: null,
    detail: null,
    fetchedAt: 0,
    issues: [],
    prs: [],
    loading: false,
  }
}

const REUSE_WINDOW_MS = 5 * 60 * 1000

function taskStateOf(getTask, sessionId) {
  try {
    return getTask(sessionId)?.state ?? null
  } catch {
    return null
  }
}

/**
 * A claim is reusable while its session is live; a just-created claim whose
 * session has not reached the store yet is also considered live briefly, so a
 * refresh cannot start a duplicate session for the same issue.
 */
function isLiveTask(getTask, claim, now) {
  const state = taskStateOf(getTask, claim.sessionId)
  if (state === null) return now - (claim.at ?? 0) < REUSE_WINDOW_MS
  return state !== 'ended'
}

/**
 * @param options.store - createWatchStore instance.
 * @param options.gh - createGhRunner instance.
 * @param options.claimer - createClaimer instance.
 * @param options.getTask - sessionId -> task snapshot (for reuse and counts).
 * @param options.autoStart - arm the timed refresh (tests pass false).
 */
export function createWatchService({
  store,
  gh,
  claimer,
  getTask = () => undefined,
  now = Date.now,
  logger = console,
  platform = process.platform,
  refreshMs = LIMITS.watchRefreshMs,
  cacheMs = LIMITS.watchCacheMs,
  claimRetryMs = 5 * 60 * 1000,
  rateLimitCooldownMs = LIMITS.watchRateLimitCooldownMs,
  probeLocal = async () => ({ ok: true }),
  getDefaultProjectRoot = () => '',
  prepareRepo = async (repo) => (repo.path
    ? { ok: true, repoPath: repo.path, worktreePath: repo.path, branch: null, reused: true, cloned: false }
    : { ok: false, error: 'path-missing' }),
  autoStart = true,
  setInterval: startInterval = globalThis.setInterval,
  clearInterval: stopInterval = globalThis.clearInterval,
} = {}) {
  const runtimes = new Map()
  const inflight = new Map()
  const claimAttempts = new Map()
  const claimInProgress = new Map()
  let viewer = { login: '', checkedAt: 0, error: null }
  let github = { status: 'checking', error: null }
  let initialized = false
  let disposed = false
  let timer = null
  let globalRefresh = null
  let rateLimitUntil = 0

  function runtimeOf(repoId) {
    let runtime = runtimes.get(repoId)
    if (runtime === undefined) {
      runtime = emptyRuntime()
      runtimes.set(repoId, runtime)
    }
    return runtime
  }

  function claimKey(repoId, kind, number) {
    return `${repoId}|${kind}|${number}`
  }

  function latestTaskState(claim) {
    return claim === null ? null : taskStateOf(getTask, claim.sessionId)
  }

  async function probeViewer(force = false) {
    if (!force && viewer.checkedAt > 0 && now() - viewer.checkedAt < cacheMs) return
    let result
    try {
      result = await gh.viewer()
    } catch (error) {
      result = { ok: false, login: '', error: error?.code ?? 'gh-failed' }
    }
    viewer = {
      login: result.login || viewer.login,
      checkedAt: now(),
      error: result.ok ? null : result.error,
    }
    github = result.ok
      ? { status: 'connected', error: null }
      : { status: 'error', error: result.error ?? 'gh-failed' }
  }

  /**
   * Claim fresh issues for one auto-claim repo. Successfully claimed or still
   * live targets are returned as handled; a failed attempt stays unseen so a
   * later refresh can retry it after the backoff.
   */
  async function autoClaim(repo, issues) {
    const seen = new Set(repo.seenIssues)
    const fresh = issues.filter((issue) => !seen.has(issue.number) && issue.state === 'open')
    const failed = new Set()
    if (fresh.length === 0) return failed
    if (repo.autoClaim !== true) return failed
    for (const issue of fresh) {
      if (disposed) return failed
      const key = claimKey(repo.id, 'issue', issue.number)
      const latest = store.latestClaim(repo.id, 'issue', issue.number)
      if (latest !== null && isLiveTask(getTask, latest, now())) continue
      const lastAttempt = claimAttempts.get(key)
      if (lastAttempt !== undefined && now() - lastAttempt < claimRetryMs) {
        failed.add(issue.number)
        continue
      }
      if (claimInProgress.has(key)) {
        failed.add(issue.number)
        continue
      }
      claimInProgress.set(key, true)
      claimAttempts.set(key, now())
      try {
        const prepared = await prepareClaim(repo, 'issue', issue.number, 'work')
        if (prepared.ok !== true) {
          failed.add(issue.number)
          logger.warn?.(`task-dashboard: auto-claim preparation skipped ${repo.id}#${issue.number} (${prepared.error})`)
          continue
        }
        const result = await claimer.start({
          repo: prepared.repo,
          kind: 'issue',
          number: issue.number,
          title: issue.title,
          url: issue.url,
          trigger: 'auto',
          mode: 'work',
        })
        if (result.ok === true) {
          const recorded = await store.recordClaim({
            repoId: repo.id,
            kind: 'issue',
            number: issue.number,
            sessionId: result.sessionId,
            trigger: 'auto',
            mode: 'work',
            title: issue.title,
            at: now(),
          }).catch(() => ({ ok: false }))
          claimAttempts.delete(key)
          if (recorded.ok !== true) logger.warn?.('task-dashboard: auto-claim record rejected')
          logger.warn?.(`task-dashboard: auto-claimed ${repo.id}#${issue.number} as ${result.sessionId}`)
        } else {
          failed.add(issue.number)
          logger.warn?.(`task-dashboard: auto-claim skipped ${repo.id}#${issue.number} (${result.error})`)
        }
      } finally {
        claimInProgress.delete(key)
      }
    }
    return failed
  }

  async function refreshOne(repo, { force = true } = {}) {
    const runtime = runtimeOf(repo.id)
    if (!force && runtime.fetchedAt > 0 && now() - runtime.fetchedAt < cacheMs) return runtime
    runtime.loading = true
    if (runtime.fetchedAt === 0) runtime.connection = 'loading'
    try {
      const local = await probeLocal(repo)
      if (local.ok !== true) {
        const error = new Error(local.detail ?? local.error ?? 'local probe failed')
        error.code = local.error ?? 'host-disconnected'
        throw error
      }
      const payload = await gh.fetchRepo(repo)
      if (disposed) return runtime
      const issues = normalizeIssues(repo.id, payload.issues)
      const prs = normalizePrs(repo.id, payload.prs)
      const next = {
        ...runtime,
        connection: 'connected',
        error: null,
        detail: null,
        fetchedAt: now(),
        issues,
        prs,
        loading: false,
      }
      runtimes.set(repo.id, next)
      const current = store.repos().find((entry) => entry.id === repo.id)
      if (current !== undefined) {
        try {
          const baseline = current.seenInitialized !== true
          let retry = new Set()
          if (baseline === false && current.autoClaim === true) {
            retry = await autoClaim(current, issues)
          }
          const marked = await store.markSeen(
            repo.id,
            issues.map((issue) => issue.number).filter((number) => !retry.has(number)),
          )
          if (marked.ok !== true) logger.warn?.(`task-dashboard: watch watermark rejected for ${repo.id}`)
        } catch (error) {
          // The fetched rows are already good; a failed watermark write must
          // not turn the repository into a load failure.
          logger.warn?.(`task-dashboard: watch watermark write failed for ${repo.id} (${error?.code ?? 'unknown'})`)
        }
      }
      return next
    } catch (error) {
      const code = error?.code ?? 'gh-failed'
      if (code === 'rate-limited') {
        rateLimitUntil = now() + rateLimitCooldownMs
        github = { status: 'error', error: 'rate-limited' }
      }
      const rawDetail = error?.detail ?? error?.message ?? ''
      const next = {
        ...runtime,
        connection: 'error',
        error: code,
        detail: cleanText(String(rawDetail), 300, { oneLine: true }) || null,
        loading: false,
      }
      runtimes.set(repo.id, next)
      logger.warn?.(`task-dashboard: watch refresh failed for ${repo.id} (${code}): ${String(rawDetail)}`)
      return next
    }
  }

  /**
   * GitHub answers GraphQL calls with a shared point budget. The plugin reads
   * the remaining points over REST before a refresh cycle and waits for the
   * reset instead of burning the account into a secondary limit.
   */
  async function ensureQuota() {
    if (typeof gh.quota !== 'function') return true
    const quota = await gh.quota()
    if (quota === null) return true
    if (quota.remaining >= LIMITS.watchMinGraphqlPoints) return true
    rateLimitUntil = Math.max(now() + 60000, quota.reset)
    github = { status: 'error', error: 'rate-limited' }
    for (const repo of store.repos()) {
      const runtime = runtimeOf(repo.id)
      runtime.connection = 'error'
      runtime.error = 'rate-limited'
      runtime.detail = 'GitHub GraphQL quota is below the refresh threshold'
      runtime.loading = false
    }
    return false
  }

  function refresh(repoId, { force = true } = {}) {
    const repos = store.repos()
    if (!force && now() < rateLimitUntil) {
      return Promise.resolve({ ok: false, error: 'rate-limited' })
    }
    if (typeof repoId === 'string' && repoId.length > 0) {
      const repo = repos.find((entry) => entry.id === repoId)
      if (repo === undefined) return Promise.resolve({ ok: false, error: 'not-found' })
      const existing = inflight.get(repo.id)
      if (existing !== undefined) return existing.then(() => ({ ok: true }))
      const promise = (async () => {
        await probeViewer()
        if (!(await ensureQuota())) return
        await refreshOne(repo, { force })
      })().finally(() => inflight.delete(repo.id))
      inflight.set(repo.id, promise)
      return promise.then(() => ({ ok: true }))
    }
    if (globalRefresh !== null) return globalRefresh
    globalRefresh = (async () => {
      await probeViewer()
      if (!(await ensureQuota())) return
      await Promise.allSettled(repos.map((repo) => {
        const existing = inflight.get(repo.id)
        if (existing !== undefined) return existing
        const promise = refreshOne(repo, { force })
          .finally(() => inflight.delete(repo.id))
        inflight.set(repo.id, promise)
        return promise
      }))
    })().finally(() => { globalRefresh = null })
    return globalRefresh.then(() => ({ ok: true }))
  }

  function failureEntry(repo, code, detail = '') {
    const classification = classifyFailure(code)
    const cleaned = cleanText(String(detail ?? ''), 300, { oneLine: true })
    return {
      repoId: repo.id,
      repoName: repo.name,
      error: code,
      category: classification.category,
      retryable: classification.retryable,
      ...(cleaned.length > 0 ? { detail: cleaned } : {}),
    }
  }

  const INVALID_CATEGORIES = new Set(['repo-not-found', 'no-remote', 'host-disconnected'])

  /** Identify watched repositories that no longer point at a usable checkout. */
  async function verifyRepos() {
    const invalid = []
    for (const repo of store.repos()) {
      if (disposed) break
      const local = await probeLocal(repo)
      if (local.ok !== true) {
        const entry = failureEntry(repo, local.error ?? 'host-disconnected', local.detail)
        if (INVALID_CATEGORIES.has(entry.category)) invalid.push(entry)
        continue
      }
      if (typeof gh.checkRepo === 'function') {
        try {
          await gh.checkRepo(repo)
        } catch (error) {
          const entry = failureEntry(repo, error?.code ?? 'gh-failed', error?.detail ?? error?.message)
          if (INVALID_CATEGORIES.has(entry.category)) invalid.push(entry)
        }
      }
    }
    return { ok: true, invalid }
  }

  function settingsSnapshot() {
    const configured = store.settings().projectRoot
    let defaultProjectRoot = ''
    try {
      defaultProjectRoot = getDefaultProjectRoot() ?? ''
    } catch {
      defaultProjectRoot = ''
    }
    return {
      projectRoot: configured,
      defaultProjectRoot,
      effectiveProjectRoot: configured ?? defaultProjectRoot,
    }
  }

  async function saveSettings(input = {}) {
    const projectRoot = typeof input.projectRoot === 'string' && input.projectRoot.trim().length > 0
      ? input.projectRoot.trim()
      : null
    if (projectRoot !== null) {
      const checked = validateRootPath(projectRoot, { create: input.create === true })
      if (checked.ok !== true) return checked
      try {
        await store.updateSettings({ projectRoot: checked.path })
      } catch {
        return { ok: false, error: 'persist-failed' }
      }
      return { ok: true, settings: settingsSnapshot() }
    }
    try {
      await store.updateSettings({ projectRoot: null })
    } catch {
      return { ok: false, error: 'persist-failed' }
    }
    return { ok: true, settings: settingsSnapshot() }
  }

  async function prepareClaim(repo, kind, number, mode) {
    const settings = settingsSnapshot()
    let prepared
    try {
      prepared = await prepareRepo(repo, {
        kind,
        number,
        mode,
        projectRoot: settings.effectiveProjectRoot ?? '',
      })
    } catch {
      return { ok: false, error: 'prepare-failed' }
    }
    if (prepared.ok !== true) return prepared
    if (prepared.repoPath !== repo.path) {
      try {
        await store.updateRepo(repo.id, { path: prepared.repoPath })
      } catch (error) {
        logger.warn?.(`task-dashboard: prepared checkout path not saved for ${repo.id} (${error?.code ?? 'unknown'})`)
      }
    }
    return {
      ...prepared,
      repo: {
        ...repo,
        path: prepared.worktreePath,
        checkoutPath: prepared.repoPath,
        branch: prepared.branch ?? null,
      },
    }
  }

  function snapshot() {
    const repos = store.repos().map((repo) => {
      const runtime = runtimeOf(repo.id)
      const issues = runtime.issues
      const prs = runtime.prs
      return {
        id: repo.id,
        owner: repo.owner,
        name: repo.name,
        path: repo.path,
        autoClaim: repo.autoClaim,
        connection: runtime.connection,
        error: runtime.error,
        fetchedAt: runtime.fetchedAt,
        issues,
        prs,
        counts: {
          issues: issues.length,
          openIssues: issues.filter((issue) => issue.state === 'open').length,
          prs: prs.length,
          openPrs: prs.filter((pr) => pr.state === 'open').length,
        },
      }
    })
    const failures = repos
      .filter((repo) => repo.connection === 'error')
      .map((repo) => failureEntry(repo, repo.error ?? 'gh-failed', runtimeOf(repo.id).detail))
    return {
      generatedAt: now(),
      platform,
      viewer: { login: viewer.login },
      github: { ...github },
      refreshing: globalRefresh !== null || inflight.size > 0,
      repos,
      failures,
      claims: store.claims(),
      settings: settingsSnapshot(),
    }
  }

  async function addRepo(input) {
    let added
    try {
      added = await store.addRepo(input)
    } catch {
      return { ok: false, error: 'persist-failed' }
    }
    if (added.ok !== true) return added
    runtimes.set(added.repo.id, emptyRuntime())
    void refresh(added.repo.id)
    return { ok: true, repo: added.repo }
  }

  async function removeRepo(repoId) {
    let removed
    try {
      removed = await store.removeRepo(repoId)
    } catch {
      return { ok: false, error: 'persist-failed' }
    }
    if (removed.ok !== true) return removed
    runtimes.delete(String(repoId).toLowerCase())
    return { ok: true }
  }

  async function updateRepo(repoId, patch) {
    let updated
    try {
      updated = await store.updateRepo(repoId, patch)
    } catch {
      return { ok: false, error: 'persist-failed' }
    }
    if (updated.ok !== true) return updated
    const runtime = runtimeOf(updated.repo.id)
    if (patch?.autoClaim === true && runtime.fetchedAt > 0) {
      // Enabling auto-claim now must not claim the current backlog. Without a
      // successful load there is no backlog to record, and the next successful
      // load still baselines.
      try {
        await store.markSeen(updated.repo.id, runtime.issues.map((issue) => issue.number))
      } catch {
        return { ok: false, error: 'persist-failed' }
      }
    }
    return { ok: true, repo: updated.repo }
  }

  async function startTask({ repoId, kind, number, mode = 'work', trigger = 'manual' } = {}) {
    const repo = store.repos().find((entry) => entry.id === String(repoId).toLowerCase())
    if (repo === undefined) return { ok: false, error: 'not-found' }
    const numeric = Number(number)
    if (!Number.isInteger(numeric) || numeric <= 0) return { ok: false, error: 'invalid-target' }
    if (kind !== 'pr' && kind !== 'issue') return { ok: false, error: 'invalid-target' }
    const targetKind = kind
    const runtime = runtimeOf(repo.id)
    const item = targetKind === 'pr'
      ? runtime.prs.find((row) => row.number === numeric)
      : runtime.issues.find((row) => row.number === numeric)
    if (item === undefined) return { ok: false, error: 'not-found' }
    const latest = store.latestClaim(repo.id, targetKind, numeric)
    if (latest !== null && isLiveTask(getTask, latest, now())) {
      return { ok: true, sessionId: latest.sessionId, reused: true }
    }
    const key = claimKey(repo.id, targetKind, numeric)
    const pending = claimInProgress.get(key)
    if (pending !== undefined) {
      // A second start for the same target waits for the first one instead of
      // creating a second session.
      const first = await pending
      return { ok: true, sessionId: first.sessionId, reused: true }
    }
    const attempt = (async () => {
      const prepared = await prepareClaim(repo, targetKind, numeric, mode)
      if (prepared.ok !== true) return { ok: false, error: prepared.error ?? 'prepare-failed' }
      const result = await claimer.start({
        repo: prepared.repo,
        kind: targetKind,
        number: numeric,
        title: item.title,
        url: item.url,
        trigger: trigger === 'auto' ? 'auto' : 'manual',
        mode,
      })
      const sessionId = typeof result.sessionId === 'string' ? result.sessionId : null
      if (sessionId !== null) {
        // The session exists, so the claim is auditable even when the prompt
        // that should have started it failed.
        const recorded = await store.recordClaim({
          repoId: repo.id,
          kind: targetKind,
          number: numeric,
          sessionId,
          trigger: trigger === 'auto' ? 'auto' : 'manual',
          mode,
          title: item.title,
          at: now(),
        }).catch(() => ({ ok: false }))
        if (recorded.ok !== true) logger.warn?.(`task-dashboard: claim record rejected for ${key}`)
      }
      if (result.ok !== true) {
        const failure = { ok: false, error: result.error ?? 'create-failed' }
        if (sessionId !== null) failure.sessionId = sessionId
        return failure
      }
      return { ok: true, sessionId: result.sessionId, reused: false }
    })()
    claimInProgress.set(key, attempt)
    try {
      return await attempt
    } finally {
      claimInProgress.delete(key)
    }
  }

  async function init() {
    await store.init()
    for (const repo of store.repos()) {
      if (!runtimes.has(repo.id)) runtimes.set(repo.id, emptyRuntime())
    }
    initialized = true
    if (disposed) return snapshot()
    if (autoStart) {
      if (store.repos().length > 0) void refresh(undefined, { force: false })
      timer = startInterval(() => {
        if (!disposed) void refresh(undefined, { force: false })
      }, refreshMs)
      timer?.unref?.()
    }
    return snapshot()
  }

  function dispose() {
    disposed = true
    if (timer !== null) {
      stopInterval(timer)
      timer = null
    }
    inflight.clear()
    globalRefresh = null
  }

  return {
    init,
    refresh,
    snapshot,
    addRepo,
    removeRepo,
    updateRepo,
    startTask,
    verifyRepos,
    settingsSnapshot,
    saveSettings,
    dispose,
    isInitialized: () => initialized,
    linkForSession: (sessionId) => store.claimForSession(sessionId),
  }
}
