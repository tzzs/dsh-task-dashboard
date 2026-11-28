import assert from 'node:assert/strict'
import test from 'node:test'
import { restorePersistedSessions } from '../lib/restore.js'
import { createTaskStore } from '../lib/store.js'
import { eventFactory, header, userMessage } from './helpers.mjs'

function queryFor(records, read) {
  return {
    listSessions: async () => records,
    readSession: async (id) => read(id),
  }
}

test('persisted sessions fill the board without touching live ones', async () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 10_000 })
  const liveSession = {
    id: 'session-live',
    header: header('session-live'),
    snapshotEvents: () => [event('turn/start', { turn: 1 })],
  }
  store.ingestSession(liveSession)
  const records = [
    { header: header('session-live'), live: true, persisted: false },
    { header: header('session-cold'), live: false, persisted: true },
    { header: header('session-child', { origin: 'subagent' }), live: false, persisted: true },
    { header: header('session-no-cwd', { cwd: undefined }), live: false, persisted: true },
  ]
  const ctx = {
    get: (key) => key === 'sessionQuery' ? queryFor(records, (id) => ({
      session: header(id),
      events: [
        event('user/message', userMessage('restored goal')),
        event('turn/start', { turn: 1 }),
        event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
      ],
    })) : undefined,
  }
  const result = await restorePersistedSessions({ ctx, store, logger: { warn() {} } })
  assert.equal(result.unavailable, false)
  assert.equal(result.restored, 1)
  assert.equal(store.has('session-cold'), true)
  assert.equal(store.has('session-child'), false)
  assert.equal(store.has('session-no-cwd'), false)
  assert.equal(store.getSnapshot('session-cold').title, 'restored goal')
})

test('an unreadable log keeps a card with incomplete data', async () => {
  const store = createTaskStore({ now: () => 10_000 })
  const ctx = {
    get: () => queryFor(
      [{ header: header('session-broken'), live: false, persisted: true }],
      () => { throw new Error('unreadable') },
    ),
  }
  const result = await restorePersistedSessions({ ctx, store, logger: { warn() {} } })
  assert.equal(result.failed, 1)
  const snapshot = store.getSnapshot('session-broken')
  assert.equal(snapshot.state, 'attention')
  assert.equal(snapshot.stateReason.code, 'history_unavailable')
  assert.equal(snapshot.freshness.historyIncomplete, true)
})

test('a missing or failing query service reports unavailability without throwing', async () => {
  const store = createTaskStore()
  assert.deepEqual(await restorePersistedSessions({ ctx: { get: () => undefined }, store }), {
    restored: 0, failed: 0, unavailable: true,
  })
  const failing = {
    get: () => ({
      listSessions: async () => { throw new Error('backend down') },
      readSession: async () => { throw new Error('unreachable') },
    }),
  }
  assert.deepEqual(await restorePersistedSessions({ ctx: failing, store, logger: { warn() {} } }), {
    restored: 0, failed: 0, unavailable: true,
  })
})

test('the restore limit bounds the cold read burst', async () => {
  const store = createTaskStore()
  const records = Array.from({ length: 10 }, (_, index) => ({
    header: header(`session-${index}`, { createdAt: 1_000 + index }),
    live: false,
    persisted: true,
  }))
  let reads = 0
  const ctx = {
    get: () => queryFor(records, (id) => {
      reads += 1
      return { session: header(id), events: [] }
    }),
  }
  const result = await restorePersistedSessions({ ctx, store, limit: 3 })
  assert.equal(result.restored, 3)
  assert.equal(reads, 3)
  assert.equal(store.count(), 3)
})
