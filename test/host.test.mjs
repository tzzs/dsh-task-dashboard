import assert from 'node:assert/strict'
import test from 'node:test'
import { apply, inject, name } from '../index.js'
import { FakeResponse, eventFactory, fakeRequest, flush, header, tempDir, userMessage } from './helpers.mjs'

const TEXT = '{"headline":"Host wired","progress":"Routes are live.","currentAction":"Serving.","risk":null,"nextStep":"Verify.","confidence":"high"}'

test('the host plugin registers three routes, ingests live sessions, and forwards events', async () => {
  const { dir, cleanup } = await tempDir()
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  try {
    const event = eventFactory()
    const session = {
      id: 'session-alpha',
      header: header('session-alpha'),
      snapshotEvents: () => [
        event('user/message', userMessage('host test')),
        event('turn/start', { turn: 1 }),
        event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
      ],
      requestHeader: () => ({ config: { provider: 'fake', model: 'fake-model' } }),
    }
    const routes = new Map()
    const disposers = []
    const listeners = new Map()
    const registry = { archivedSessionIds: [] }
    const cleanups = []
    const ctx = {
      logger: { warn() {} },
      webServer: {
        register(route) {
          routes.set(route.path, route)
          const dispose = () => { routes.delete(route.path) }
          disposers.push(dispose)
          return dispose
        },
      },
      sessions: { list: () => [session] },
      llm: {
        async prepareCall(config) {
          return {
            config: { ...config, maxTokens: 600 },
            stream: async function* () {
              yield { type: 'text-delta', index: 0, text: TEXT }
              yield { type: 'finish', reason: { kind: 'stop' } }
            },
          }
        },
      },
      get(key) {
        if (key === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'fake', model: 'fake-model' }) }
        if (key === 'connection') return { requestRejection: () => undefined }
        if (key === 'workspaceRegistry') return registry
        return undefined
      },
      on(eventName, listener) {
        listeners.set(eventName, listener)
        return () => listeners.delete(eventName)
      },
      effect(fn) {
        const dispose = fn()
        cleanups.push(dispose)
        return dispose
      },
    }

    assert.equal(name, 'task-dashboard')
    assert.deepEqual(inject, ['webServer', 'sessions', 'llm', 'connection'])
    apply(ctx)
    await flush()

    assert.deepEqual([...routes.keys()].sort(), [
      '/task-dashboard/events', '/task-dashboard/state', '/task-dashboard/summary',
      '/task-dashboard/watch', '/task-dashboard/watch/refresh', '/task-dashboard/watch/repos',
      '/task-dashboard/watch/settings', '/task-dashboard/watch/start', '/task-dashboard/watch/verify',
    ])
    assert.deepEqual([...listeners.keys()].sort(), ['session/created', 'session/disposed', 'session/event', 'workspace/session-archived', 'workspace/session-unarchiving'])

    const first = new FakeResponse()
    routes.get('/task-dashboard/state').handler(fakeRequest({ method: 'GET' }), first)
    await flush()
    const firstBody = first.json()
    assert.equal(firstBody.ok, true)
    assert.equal(firstBody.tasks[0].sessionId, 'session-alpha')
    assert.equal(firstBody.tasks[0].state, 'continuable')
    assert.equal(firstBody.tasks[0].title, 'host test')

    listeners.get('session/event')(session, {
      type: 'tool/call', seq: 3, time: 9_000,
      data: { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"ls"}' },
    })
    const second = new FakeResponse()
    routes.get('/task-dashboard/state').handler(fakeRequest({ method: 'GET' }), second)
    await flush()
    assert.equal(second.json().tasks[0].currentTool.name, 'bash')
    assert.equal(second.json().tasks[0].state, 'running')

    listeners.get('workspace/session-archived')({ sessionId: 'session-alpha' })
    const archived = new FakeResponse()
    routes.get('/task-dashboard/state').handler(fakeRequest({ method: 'GET' }), archived)
    await flush()
    assert.equal(archived.json().tasks[0].state, 'ended')
    assert.equal(archived.json().tasks[0].stateReason.code, 'archived')
    listeners.get('workspace/session-unarchiving')({ sessionId: 'session-alpha' })
    const unarchived = new FakeResponse()
    routes.get('/task-dashboard/state').handler(fakeRequest({ method: 'GET' }), unarchived)
    await flush()
    assert.equal(unarchived.json().tasks[0].state, 'running')
    listeners.get('session/disposed')(session)
    assert.equal(cleanups.length > 0, true)
    cleanups.forEach((cleanup) => { if (typeof cleanup === 'function') cleanup() })
    assert.equal(routes.size, 0)
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    await cleanup()
  }
})
