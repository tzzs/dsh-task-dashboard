import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoutes } from '../lib/http/routes.js'
import { createTaskStore } from '../lib/store.js'
import { FakeResponse, eventFactory, fakeRequest, flush, header, userMessage } from './helpers.mjs'

/**
 * The DSH `connection` service as it exists in the running Host: credential
 * verification, peer admission, and the carrier fence live in the service and
 * in the `webserver/authorize` event. The service itself exposes no per-request
 * rejection helper, so a route that asks one for a status code cannot be
 * answered by the real Host.
 */
function realConnectionService() {
  return {
    rpc: {},
    fetch: {},
    browserPeer: { id: 'peer-browser' },
    allowsRemoteAuthorities: false,
    authentication: {
      register() { return () => {} },
      authenticate() { return { peer: { id: 'peer-owner' } } },
    },
    createPeer() { return { id: 'peer-new' } },
    admit() { return { peer: { id: 'peer-owner' } } },
  }
}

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
  const scheduler = { request() { return 'queued' } }
  const routes = createRoutes({
    store,
    scheduler,
    watch: undefined,
    getConnection: overrides.getConnection ?? (() => realConnectionService()),
    logger: { warn() {} },
    now: () => 6_000,
    version: '9.9.9',
  })
  return { store, routes }
}

test('a route serves its payload when the real Connection service has no rejection helper', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.state(fakeRequest({ method: 'GET' }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().ok, true)
})

test('the SSE stream opens when the real Connection service has no rejection helper', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.events(fakeRequest({ method: 'GET' }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'text/event-stream; charset=utf-8')
  assert.match(res.body(), /event: snapshot/)
})

test('the summary route answers a valid request when the real Connection service has no rejection helper', async () => {
  const { routes } = setup()
  const res = new FakeResponse()
  routes.summary(fakeRequest({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'session-alpha' }),
  }), res)
  await flush()
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().ok, true)
})
