/**
 * The exact Task Dashboard and Task Watch routes. Every handler runs the Host's same-origin
 * and browser-auth fence first, owns its response, and keeps internal error
 * detail out of the reply.
 */

import { LIMITS, ROUTES, VERSION } from '../constants.js'
import { createSseHub } from './sse.js'

function failure(code) {
  return { ok: false, error: { code } }
}

function sendJson(res, status, payload) {
  if (res.writableEnded === true) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function sendMethodNotAllowed(res, allow) {
  if (res.writableEnded === true) return
  res.statusCode = 405
  res.setHeader('allow', allow)
  res.end()
}

function isJsonRequest(req) {
  const essence = String(req.headers?.['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
  return essence === 'application/json'
}

async function readBoundedBody(req, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) {
      req.resume?.()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * @param options.store - TaskStore.
 * @param options.scheduler - summary scheduler.
 * @param options.getConnection - returns the optional Connection service.
 * @param options.version - package version in the state payload.
 */
export function createRoutes({
  store,
  scheduler,
  watch,
  getConnection = () => undefined,
  version = VERSION,
  logger = console,
  now = Date.now,
} = {}) {
  const sse = createSseHub({ logger })
  const unsubscribe = store.on((event) => sse.broadcast(event))

  async function readJson(req, res) {
    if (!isJsonRequest(req)) {
      sendJson(res, 415, failure('unsupported-media-type'))
      return null
    }
    const declared = Number(req.headers?.['content-length'])
    if (Number.isFinite(declared) && declared > LIMITS.httpBodyBytes) {
      sendJson(res, 413, failure('payload-too-large'))
      return null
    }
    const body = await readBoundedBody(req, LIMITS.httpBodyBytes)
    if (body === null) {
      sendJson(res, 413, failure('payload-too-large'))
      return null
    }
    try {
      return JSON.parse(body)
    } catch {
      sendJson(res, 400, failure('bad-request'))
      return null
    }
  }

  /**
   * The Host's own trust fence.
   *
   * DSH 0.3.0 moved request admission into the Web server: `webserver/authorize`
   * resolves the route's policy (these routes declare none, so the default
   * `required` applies), `connection.authentication` verifies the credential,
   * and an admitted request reaches a handler with its Peer. The service no
   * longer exposes a per-request rejection helper, so a Host that provides one
   * is asked directly and a Host that does not is trusted to have admitted the
   * request already.
   *
   * @param req - the incoming request.
   * @param res - the response the fence owns when it refuses.
   * @returns whether the request was refused.
   */
  function rejected(req, res) {
    const connection = getConnection()
    if (connection === undefined || connection === null || typeof connection.requestRejection !== 'function') {
      return false
    }
    const rejection = connection.requestRejection(req)
    if (rejection === undefined || rejection === null) return false
    res.statusCode = rejection
    res.end()
    return true
  }

  function guard(method, run) {
    return (req, res) => {
      try {
        if (rejected(req, res)) return
      } catch (error) {
        logger.warn?.(`task-dashboard: request fence failed (${error?.code ?? 'unknown'})`)
        sendJson(res, 500, failure('internal-error'))
        return
      }
      if (req.method !== method) {
        sendMethodNotAllowed(res, method)
        return
      }
      Promise.resolve()
        .then(() => run(req, res))
        .catch((error) => {
          logger.warn?.(`task-dashboard: ${req.method} ${req.url ?? ''} failed (${error?.code ?? 'unknown'})`)
          sendJson(res, 500, failure('internal-error'))
        })
    }
  }

  const state = guard('GET', (_req, res) => {
    const snapshot = store.snapshot()
    sendJson(res, 200, {
      ok: true,
      generatedAt: snapshot.generatedAt,
      version,
      tasks: snapshot.tasks,
    })
  })

  const events = (req, res) => {
    try {
      if (rejected(req, res)) return
    } catch (error) {
      logger.warn?.(`task-dashboard: stream fence failed (${error?.code ?? 'unknown'})`)
      sendJson(res, 500, failure('internal-error'))
      return
    }
    if (req.method !== 'GET') {
      sendMethodNotAllowed(res, 'GET')
      return
    }
    const snapshot = store.snapshot()
    sse.connect(req, res, {
      type: 'snapshot',
      generatedAt: snapshot.generatedAt,
      version,
      tasks: snapshot.tasks,
    })
  }

  const summary = guard('POST', async (req, res) => {
    const value = await readJson(req, res)
    if (value === null) return
    if (!isRecord(value) || typeof value.sessionId !== 'string'
      || value.sessionId.length === 0 || value.sessionId.length > 200
      || !/^[A-Za-z0-9._:-]+$/.test(value.sessionId)) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    const task = store.getSnapshot(value.sessionId)
    if (task === undefined) {
      sendJson(res, 404, failure('not-found'))
      return
    }
    scheduler.request(value.sessionId, { manual: true })
    const current = store.getSnapshot(value.sessionId)
    sendJson(res, 200, {
      ok: true,
      sessionId: value.sessionId,
      summaryStatus: current?.summaryStatus ?? 'idle',
    })
  })

  function watchFailure(res, result) {
    const code = typeof result?.error === 'string' ? result.error : 'bad-request'
    const status = code === 'not-found' ? 404
      : code === 'agent-unavailable' ? 503
        : code === 'persist-failed' ? 500
          : code === 'already-watched' || code === 'too-many-repos' || code === 'path-missing' ? 409
            : 400
    sendJson(res, status, { ok: false, error: { code } })
  }

  const watchState = guard('GET', (_req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    sendJson(res, 200, { ok: true, ...watch.snapshot() })
  })

  const watchRefresh = guard('POST', async (req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    const value = await readJson(req, res)
    if (value === null) return
    if (!isRecord(value)) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    const repoId = typeof value.repoId === 'string' && value.repoId.length > 0 ? value.repoId : undefined
    if (repoId !== undefined && repoId.length > 200) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    void Promise.resolve(watch.refresh(repoId, { force: true })).catch((error) => {
      logger.warn?.(`task-dashboard: watch refresh failed (${error?.code ?? 'unknown'})`)
    })
    sendJson(res, 202, { ok: true, started: true, repoId: repoId ?? null })
  })

  const watchRepos = guard('POST', async (req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    const value = await readJson(req, res)
    if (value === null) return
    if (!isRecord(value) || typeof value.action !== 'string') {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    if (value.action === 'add') {
      if (typeof value.repo !== 'string' || value.repo.length === 0 || value.repo.length > 200) {
        sendJson(res, 400, failure('bad-request'))
        return
      }
      const result = await watch.addRepo({
        repo: value.repo,
        path: typeof value.path === 'string' ? value.path : '',
        autoClaim: value.autoClaim === true,
      })
      if (result.ok !== true) {
        watchFailure(res, result)
        return
      }
      sendJson(res, 200, { ok: true, repo: result.repo })
      return
    }
    if (typeof value.repoId !== 'string' || value.repoId.length === 0 || value.repoId.length > 200) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    if (value.action === 'remove') {
      const result = await watch.removeRepo(value.repoId)
      if (result.ok !== true) {
        watchFailure(res, result)
        return
      }
      sendJson(res, 200, { ok: true })
      return
    }
    if (value.action === 'update') {
      const patch = {}
      if (Object.hasOwn(value, 'path')) patch.path = typeof value.path === 'string' ? value.path : ''
      if (Object.hasOwn(value, 'autoClaim')) patch.autoClaim = value.autoClaim === true
      const result = await watch.updateRepo(value.repoId, patch)
      if (result.ok !== true) {
        watchFailure(res, result)
        return
      }
      sendJson(res, 200, { ok: true, repo: result.repo })
      return
    }
    sendJson(res, 400, failure('bad-request'))
  })

  const watchStart = guard('POST', async (req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    const value = await readJson(req, res)
    if (value === null) return
    if (!isRecord(value) || typeof value.repoId !== 'string' || value.repoId.length === 0
      || (value.kind !== 'issue' && value.kind !== 'pr')) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    const number = Number(value.number)
    if (!Number.isInteger(number) || number <= 0) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    const mode = value.mode === 'review' || value.mode === 'fix' ? value.mode : 'work'
    const result = await watch.startTask({
      repoId: value.repoId,
      kind: value.kind,
      number,
      mode,
    })
    if (result.ok !== true) {
      watchFailure(res, result)
      return
    }
    sendJson(res, 200, { ok: true, sessionId: result.sessionId, reused: result.reused === true })
  })

  const watchVerify = guard('POST', async (req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    const value = await readJson(req, res)
    if (value === null) return
    if (!isRecord(value)) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    const result = await watch.verifyRepos()
    sendJson(res, 200, { ok: true, invalid: Array.isArray(result?.invalid) ? result.invalid : [] })
  })

  const watchSettingsGet = guard('GET', (_req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    sendJson(res, 200, { ok: true, settings: watch.settingsSnapshot() })
  })

  const watchSettings = guard('POST', async (req, res) => {
    if (watch === undefined || watch === null) {
      sendJson(res, 404, failure('not-enabled'))
      return
    }
    const value = await readJson(req, res)
    if (value === null) return
    if (!isRecord(value) || (value.projectRoot !== null && typeof value.projectRoot !== 'string')) {
      sendJson(res, 400, failure('bad-request'))
      return
    }
    const result = await watch.saveSettings({
      projectRoot: value.projectRoot,
      create: value.create === true,
    })
    if (result.ok !== true) {
      watchFailure(res, result)
      return
    }
    sendJson(res, 200, { ok: true, settings: result.settings })
  })

  function dispose() {
    unsubscribe()
    sse.dispose()
  }

  return { state, events, summary, watch: watchState, watchRefresh, watchRepos, watchStart, watchVerify, watchSettingsGet, watchSettings, sse, dispose, routes: ROUTES }
}
