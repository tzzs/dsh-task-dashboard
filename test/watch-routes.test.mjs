import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoutes } from '../lib/http/routes.js'
import { createTaskStore } from '../lib/store.js'
import { FakeResponse, fakeRequest, flush } from './helpers.mjs'

function setup(overrides = {}) {
  const store = createTaskStore()
  const calls = []
  const watch = overrides.watch === null ? null : {
    snapshot: () => ({
      generatedAt: 1_000, platform: 'win32', viewer: { login: 'tzzs' },
      github: { status: 'connected', error: null }, refreshing: false,
      repos: [], failures: [], claims: [],
    }),
    refresh: async (repoId, options) => { calls.push({ kind: 'refresh', repoId, options }); return { ok: true } },
    addRepo: async (input) => {
      calls.push({ kind: 'add', input })
      if (input.repo === 'bad') return { ok: false, error: 'invalid-repo' }
      return { ok: true, repo: { id: input.repo, path: input.path, autoClaim: input.autoClaim } }
    },
    removeRepo: async (repoId) => {
      calls.push({ kind: 'remove', repoId })
      return repoId === 'missing/repo' ? { ok: false, error: 'not-found' } : { ok: true }
    },
    updateRepo: async (repoId, patch) => {
      calls.push({ kind: 'update', repoId, patch })
      return { ok: true, repo: { id: repoId, ...patch } }
    },
    verifyRepos: async () => {
      calls.push({ kind: 'verify' })
      return { ok: true, invalid: [{ repoId: 'tzzs/gone', category: 'repo-not-found' }] }
    },
    settingsSnapshot: () => ({ projectRoot: null, defaultProjectRoot: 'E:\dsh-default', effectiveProjectRoot: 'E:\dsh-default' }),
    saveSettings: async (input) => {
      calls.push({ kind: 'settings', input })
      if (input.projectRoot === 'bad') return { ok: false, error: 'invalid-path' }
      return { ok: true, settings: { projectRoot: input.projectRoot ?? null, defaultProjectRoot: 'E:\dsh-default', effectiveProjectRoot: input.projectRoot ?? 'E:\dsh-default' } }
    },
    startTask: async (input) => {
      calls.push({ kind: 'start', input })
      if (input.number === 404) return { ok: false, error: 'not-found' }
      if (input.number === 409) return { ok: false, error: 'path-missing' }
      return { ok: true, sessionId: 'session-new', reused: false }
    },
    ...overrides.watch,
  }
  const routes = createRoutes({
    store,
    scheduler: { request() {} },
    watch,
    getConnection: overrides.getConnection ?? (() => ({ requestRejection: () => undefined })),
    logger: { warn() {} },
  })
  return { routes, calls }
}

function post(path, body, headers = {}) {
  return fakeRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

test('the watch snapshot route returns the cache read model', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.watch(fakeRequest({ method: 'GET' }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  const body = res.json()
  assert.equal(body.ok, true)
  assert.equal(body.platform, 'win32')
  assert.equal(body.github.status, 'connected')
})

test('watch routes run the connection fence and refuse wrong methods', async () => {
  const fenced = setup({ getConnection: () => ({ requestRejection: () => 403 }) })
  for (const [handler, method] of [
    [fenced.routes.watch, 'GET'], [fenced.routes.watchRefresh, 'POST'],
    [fenced.routes.watchRepos, 'POST'], [fenced.routes.watchStart, 'POST'],
    [fenced.routes.watchVerify, 'POST'], [fenced.routes.watchSettingsGet, 'GET'],
    [fenced.routes.watchSettings, 'POST'],
  ]) {
    const res = new FakeResponse()
    handler(fakeRequest({ method }), res)
    await flush()
    assert.equal(res.statusCode, 403)
  }
  const { routes } = setup()
  for (const handler of [routes.watchRefresh, routes.watchRepos, routes.watchStart, routes.watchVerify, routes.watchSettings]) {
    const res = new FakeResponse()
    handler(fakeRequest({ method: 'GET' }), res)
    await flush()
    assert.equal(res.statusCode, 405)
    assert.equal(res.headers.allow, 'POST')
  }
})

test('refresh starts a background pass and answers 202', async () => {
  const { routes, calls } = setup()
  const res = new FakeResponse()
  routes.watchRefresh(post('/task-dashboard/watch/refresh', { repoId: 'tzzs/demo' }), res)
  await flush()
  assert.equal(res.statusCode, 202)
  assert.deepEqual(res.json(), { ok: true, started: true, repoId: 'tzzs/demo' })
  assert.deepEqual(calls[0], { kind: 'refresh', repoId: 'tzzs/demo', options: { force: true } })
})

test('repository actions validate input and map domain failures', async () => {
  const { routes, calls } = setup()
  const add = new FakeResponse()
  routes.watchRepos(post('/task-dashboard/watch/repos', {
    action: 'add', repo: 'tzzs/demo', path: 'E:\\workspaces\\demo', autoClaim: true,
  }), add)
  await flush()
  assert.equal(add.statusCode, 200)
  assert.deepEqual(calls[0], {
    kind: 'add',
    input: { repo: 'tzzs/demo', path: 'E:\\workspaces\\demo', autoClaim: true },
  })

  const invalid = new FakeResponse()
  routes.watchRepos(post('/task-dashboard/watch/repos', { action: 'add', repo: 'bad' }), invalid)
  await flush()
  assert.equal(invalid.statusCode, 400)
  assert.equal(invalid.json().error.code, 'invalid-repo')

  const remove = new FakeResponse()
  routes.watchRepos(post('/task-dashboard/watch/repos', { action: 'remove', repoId: 'missing/repo' }), remove)
  await flush()
  assert.equal(remove.statusCode, 404)

  const update = new FakeResponse()
  routes.watchRepos(post('/task-dashboard/watch/repos', { action: 'update', repoId: 'tzzs/demo', autoClaim: false }), update)
  await flush()
  assert.equal(update.statusCode, 200)
  assert.deepEqual(calls.at(-1), { kind: 'update', repoId: 'tzzs/demo', patch: { autoClaim: false } })

  const unknown = new FakeResponse()
  routes.watchRepos(post('/task-dashboard/watch/repos', { action: 'explode', repoId: 'tzzs/demo' }), unknown)
  await flush()
  assert.equal(unknown.statusCode, 400)
})

test('start validates the target and maps claim failures', async () => {
  const { routes, calls } = setup()
  const ok = new FakeResponse()
  routes.watchStart(post('/task-dashboard/watch/start', { repoId: 'tzzs/demo', kind: 'pr', number: 12, mode: 'review' }), ok)
  await flush()
  assert.equal(ok.statusCode, 200)
  assert.deepEqual(ok.json(), { ok: true, sessionId: 'session-new', reused: false })
  assert.deepEqual(calls[0], {
    kind: 'start',
    input: { repoId: 'tzzs/demo', kind: 'pr', number: 12, mode: 'review' },
  })

  const missing = new FakeResponse()
  routes.watchStart(post('/task-dashboard/watch/start', { repoId: 'tzzs/demo', kind: 'issue', number: 404 }), missing)
  await flush()
  assert.equal(missing.statusCode, 404)

  const path = new FakeResponse()
  routes.watchStart(post('/task-dashboard/watch/start', { repoId: 'tzzs/demo', kind: 'issue', number: 409 }), path)
  await flush()
  assert.equal(path.statusCode, 409)
  assert.equal(path.json().error.code, 'path-missing')

  for (const body of [
    { repoId: 'tzzs/demo', kind: 'nonsense', number: 1 },
    { repoId: 'tzzs/demo', kind: 'issue', number: 0 },
    { repoId: '', kind: 'issue', number: 1 },
  ]) {
    const res = new FakeResponse()
    routes.watchStart(post('/task-dashboard/watch/start', body), res)
    await flush()
    assert.equal(res.statusCode, 400)
  }
})

test('watch bodies keep the JSON media-type and size limits', async () => {
  const { routes } = setup()
  const wrongType = new FakeResponse()
  routes.watchRefresh(fakeRequest({ method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' }), wrongType)
  await flush()
  assert.equal(wrongType.statusCode, 415)

  const tooLarge = new FakeResponse()
  routes.watchRefresh(fakeRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': String(17 * 1024) },
    body: '{}',
  }), tooLarge)
  await flush()
  assert.equal(tooLarge.statusCode, 413)

  const badJson = new FakeResponse()
  routes.watchRepos(post('/task-dashboard/watch/repos', '{'), badJson)
  await flush()
  assert.equal(badJson.statusCode, 400)
})

test('routes without a watch service stay explicit instead of throwing', async () => {
  const { routes } = setup({ watch: null })
  for (const [handler, method] of [
    [routes.watch, 'GET'], [routes.watchRefresh, 'POST'],
    [routes.watchRepos, 'POST'], [routes.watchStart, 'POST'],
    [routes.watchVerify, 'POST'], [routes.watchSettingsGet, 'GET'],
    [routes.watchSettings, 'POST'],
  ]) {
    const res = new FakeResponse()
    handler(fakeRequest({ method }), res)
    await flush()
    assert.equal(res.statusCode, 404)
    assert.equal(res.json().error.code, 'not-enabled')
  }
})

test('the verify route lists invalid watched items without removing them', async () => {
  const { routes, calls } = setup()
  const res = new FakeResponse()
  routes.watchVerify(post('/task-dashboard/watch/verify', {}), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), {
    ok: true,
    invalid: [{ repoId: 'tzzs/gone', category: 'repo-not-found' }],
  })
  assert.deepEqual(calls, [{ kind: 'verify' }])
})

test('settings return the configured and DSH-default project roots', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.watchSettingsGet(fakeRequest({ method: 'GET' }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().settings.defaultProjectRoot, 'E:\dsh-default')
  assert.equal(res.json().settings.effectiveProjectRoot, 'E:\dsh-default')
})

test('settings save validates the root and can restore the default', async () => {
  const { routes, calls } = setup()
  const saved = new FakeResponse()
  routes.watchSettings(post('/task-dashboard/watch/settings', { projectRoot: 'E:\projects', create: true }), saved)
  await flush()
  assert.equal(saved.statusCode, 200)
  assert.deepEqual(calls.at(-1), { kind: 'settings', input: { projectRoot: 'E:\projects', create: true } })
  const reset = new FakeResponse()
  routes.watchSettings(post('/task-dashboard/watch/settings', { projectRoot: null }), reset)
  await flush()
  assert.equal(reset.statusCode, 200)
  assert.equal(reset.json().settings.projectRoot, null)
  const bad = new FakeResponse()
  routes.watchSettings(post('/task-dashboard/watch/settings', { projectRoot: 'bad' }), bad)
  await flush()
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.json().error.code, 'invalid-path')
})
