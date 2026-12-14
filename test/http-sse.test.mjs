import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoutes } from '../lib/http/routes.js'
import { createSseHub, formatSse } from '../lib/http/sse.js'
import { createTaskStore } from '../lib/store.js'
import { FakeResponse, eventFactory, fakeRequest, flush, header, userMessage } from './helpers.mjs'

function setup(overrides = {}) {
  const store = createTaskStore({ now: () => 6_000 })
  const event = eventFactory()
  const session = {
    id: 'session-alpha',
    header: header('session-alpha'),
    snapshotEvents: () => [
      event('user/message', userMessage('build the board')),
      event('turn/start', { turn: 1 }),
    ],
  }
  store.ingestSession(session)
  const requests = []
  const scheduler = {
    request(sessionId, options) {
      requests.push({ sessionId, options })
      store.setSummaryStatus(sessionId, 'queued')
      return 'queued'
    },
  }
  const routes = createRoutes({
    store,
    scheduler,
    getConnection: overrides.getConnection ?? (() => ({ requestRejection: () => undefined })),
    logger: { warn() {} },
    now: () => 6_000,
    version: '9.9.9',
  })
  return { store, session, requests, routes }
}

test('state returns the version, generation time, and tasks', async () => {
  const { routes, store } = setup()
  store.setSummary('session-alpha', {
    headline: 'H', progress: 'P', currentAction: 'C', risk: null, nextStep: null,
    confidence: 'high', generatedAt: 2_000, basedOnEventSeq: 1,
  })
  const res = new FakeResponse()
  routes.state(fakeRequest({ method: 'GET' }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/json; charset=utf-8')
  assert.equal(res.headers['cache-control'], 'no-store')
  const body = res.json()
  assert.equal(body.ok, true)
  assert.equal(body.version, '9.9.9')
  assert.equal(body.generatedAt, 6_000)
  assert.equal(body.tasks[0].sessionId, 'session-alpha')
  assert.equal(body.tasks[0].semanticSummary.headline, 'H')
})

test('a Host without a request-rejection helper serves the route', async () => {
  // DSH 0.3.0 admits requests in the Web server (`webserver/authorize` plus
  // `connection.authentication`) and no longer offers a per-request rejection
  // helper, so the routes rely on that admission instead of refusing.
  const { routes } = setup({ getConnection: () => undefined })
  const cases = [
    [routes.state, fakeRequest({ method: 'GET' })],
    [routes.events, fakeRequest({ method: 'GET' })],
    [routes.summary, fakeRequest({
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId: 'session-alpha' }),
    })],
  ]
  for (const [handler, request] of cases) {
    const res = new FakeResponse()
    handler(request, res)
    await flush()
    assert.equal(res.statusCode, 200)
  }
})

test('every route runs the connection fence first', async () => {
  let calls = 0
  const { routes } = setup({
    getConnection: () => ({
      requestRejection: () => { calls += 1; return 403 },
    }),
  })
  for (const [handler, method] of [[routes.state, 'GET'], [routes.events, 'GET'], [routes.summary, 'POST']]) {
    const res = new FakeResponse()
    handler(fakeRequest({ method }), res)
    await flush()
    assert.equal(res.statusCode, 403)
  }
  assert.equal(calls, 3)
})

test('a wrong method gets 405 with an Allow header', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.state(fakeRequest({ method: 'POST' }), res)
  await flush()
  assert.equal(res.statusCode, 405)
  assert.equal(res.headers.allow, 'GET')
})

test('summary validates content type, body size, shape, and target', async () => {
  const { routes, requests } = setup()
  const cases = [
    [{ headers: { 'content-type': 'text/plain' }, body: '{}' }, 415],
    [{ headers: { 'content-type': 'application/json', 'content-length': '999999' }, body: '{}' }, 413],
    [{ headers: { 'content-type': 'application/json' }, body: '{' }, 400],
    [{ headers: { 'content-type': 'application/json' }, body: '[]' }, 400],
    [{ headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: '../x' }) }, 400],
    [{ headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: 'session-missing' }) }, 404],
  ]
  for (const [request, status] of cases) {
    const res = new FakeResponse()
    routes.summary(fakeRequest({ method: 'POST', ...request }), res)
    await flush()
    assert.equal(res.statusCode, status)
  }
  assert.equal(requests.length, 0)
})

test('summary accepts a valid request and returns the scheduler status', async () => {
  const { routes, requests, store } = setup()
  const res = new FakeResponse()
  routes.summary(fakeRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-alpha' }),
  }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.deepEqual(requests, [{ sessionId: 'session-alpha', options: { manual: true } }])
  const body = res.json()
  assert.equal(body.ok, true)
  assert.equal(body.summaryStatus, 'queued')
  assert.equal(store.getSnapshot('session-alpha').summaryStatus, 'queued')
})

test('an oversized streamed body is rejected', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.summary(fakeRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-alpha', padding: 'x'.repeat(20_000) }),
  }), res)
  await flush()
  assert.equal(res.statusCode, 413)
})

test('the event route opens with a snapshot and broadcasts task deltas', async () => {
  const { routes, store, session } = setup()
  const res = new FakeResponse()
  const req = fakeRequest({ method: 'GET', url: '/task-dashboard/events' })
  routes.events(req, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'text/event-stream; charset=utf-8')
  assert.match(res.body(), /^: connected\n\n/)
  assert.match(res.body(), /event: snapshot\n/)
  assert.match(res.body(), /session-alpha/)

  res.chunks.length = 0
  store.handleEvent(session, { type: 'tool/call', seq: 99, time: 9_000, data: { turn: 1, step: 1, callId: 'c', name: 'bash', arguments: '{}' } })
  assert.match(res.body(), /event: patch\n/)
  assert.match(res.body(), /currentTool/)

  res.chunks.length = 0
  store.setSummaryStatus('session-alpha', 'generating')
  assert.match(res.body(), /event: summary\n/)
  assert.match(res.body(), /"summaryStatus":"generating"/)

  res.emit('close')
  assert.equal(routes.sse.size(), 0)
})

test('reconnecting creates a fresh snapshot and a removed task disappears', async () => {
  const { routes, store } = setup()
  const first = new FakeResponse()
  routes.events(fakeRequest({ method: 'GET' }), first)
  first.emit('close')
  store.remove('session-alpha')
  const second = new FakeResponse()
  routes.events(fakeRequest({ method: 'GET' }), second)
  assert.match(second.body(), /event: snapshot\n/)
  assert.equal(second.body().includes('session-alpha'), false)
})

test('the event route rejects non-GET and a full client table', async () => {
  const { routes } = setup()
  const wrong = new FakeResponse()
  routes.events(fakeRequest({ method: 'POST' }), wrong)
  assert.equal(wrong.statusCode, 405)
  const responses = []
  for (let index = 0; index < 20; index += 1) {
    const res = new FakeResponse()
    responses.push(res)
    routes.events(fakeRequest({ method: 'GET' }), res)
  }
  const extra = new FakeResponse()
  routes.events(fakeRequest({ method: 'GET' }), extra)
  assert.equal(extra.statusCode, 503)
  for (const res of responses) res.emit('close')
})

test('the SSE hub heartbeats, serializes named frames, and disposes every client', () => {
  let heartbeat = null
  const hub = createSseHub({
    heartbeatMs: 5_000,
    maxClients: 1,
    setInterval: (fn) => { heartbeat = fn; return 1 },
    clearInterval: () => {},
    logger: { warn() {} },
  })
  assert.match(formatSse({ type: 'patch', sessionId: 'a' }), /^event: patch\ndata: /)
  const res = new FakeResponse()
  const client = hub.connect(fakeRequest({ method: 'GET' }), res, { type: 'snapshot', tasks: [] })
  assert.ok(client !== null)
  res.chunks.length = 0
  heartbeat()
  assert.equal(res.body(), ': ping\n\n')
  const overflow = new FakeResponse()
  assert.equal(hub.connect(fakeRequest({ method: 'GET' }), overflow), null)
  assert.equal(overflow.statusCode, 503)
  hub.dispose()
  assert.equal(res.writableEnded, true)
  assert.equal(hub.size(), 0)
})

test('a broken SSE write removes only the broken client', () => {
  const hub = createSseHub({ setInterval: () => 1, clearInterval: () => {}, logger: { warn() {} } })
  const good = new FakeResponse()
  const bad = new FakeResponse()
  hub.connect(fakeRequest({ method: 'GET' }), good)
  hub.connect(fakeRequest({ method: 'GET' }), bad)
  bad.write = () => { throw new Error('gone') }
  hub.broadcast({ type: 'patch', sessionId: 'a' })
  assert.equal(hub.size(), 1)
  hub.dispose()
})

test('a client above the buffer cap is closed instead of buffering forever', () => {
  const hub = createSseHub({
    maxBufferedBytes: 1_000,
    setInterval: () => 1,
    clearInterval: () => {},
    logger: { warn() {} },
  })
  const res = new FakeResponse()
  hub.connect(fakeRequest({ method: 'GET' }), res)
  res.writableLength = 5_000
  hub.broadcast({ type: 'patch', sessionId: 'a' })
  assert.equal(hub.size(), 0)
  assert.equal(res.writableEnded, true)
})
