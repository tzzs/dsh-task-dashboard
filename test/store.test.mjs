import assert from 'node:assert/strict'
import test from 'node:test'
import { createTaskStore } from '../lib/store.js'
import { eventFactory, header, toolResult, userMessage } from './helpers.mjs'

function fakeSession(id = 'session-alpha', events = [], extra = {}) {
  const sessionHeader = header(id, extra)
  return {
    id,
    header: sessionHeader,
    snapshotEvents: () => events,
  }
}

function summary(headline = 'Working') {
  return {
    headline, progress: 'progress', currentAction: 'action',
    risk: null, nextStep: null, confidence: 'high',
    generatedAt: 2_000, basedOnEventSeq: 0,
  }
}

function collect(store) {
  const events = []
  store.on((event) => events.push(event))
  return events
}

test('a live session becomes an upsert and a full TaskSnapshot', () => {
  const event = eventFactory()
  const events = [
    event('user/message', userMessage('build it')),
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ]
  const store = createTaskStore({ now: () => 3_000 })
  const deltas = collect(store)
  const snapshot = store.ingestSession(fakeSession('session-alpha', events))
  assert.equal(snapshot.state, 'continuable')
  assert.equal(snapshot.title, 'build it')
  assert.equal(store.count(), 1)
  assert.equal(deltas.length, 1)
  assert.equal(deltas[0].type, 'upsert')
  assert.equal(deltas[0].task.sessionId, 'session-alpha')
})

test('task changes publish a patch, and state changes publish an upsert', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  const deltas = collect(store)
  const session = fakeSession('session-alpha', [event('turn/start', { turn: 1 })])
  store.ingestSession(session)
  deltas.length = 0
  store.handleEvent(session, event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"ls"}' }))
  assert.deepEqual(deltas.map((delta) => delta.type), ['patch'])
  assert.equal(deltas[0].patch.currentTool.name, 'bash')
  deltas.length = 0
  store.handleEvent(session, event('turn/end', { turn: 1, reason: { kind: 'completed' } }))
  assert.deepEqual(deltas.map((delta) => delta.type), ['upsert'])
})

test('summary updates travel separately and keep the old value while generating', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  store.ingestSession(fakeSession('session-alpha', [event('turn/start', { turn: 1 })]))
  const deltas = collect(store)
  store.setSummary('session-alpha', summary('first'))
  assert.deepEqual(deltas.map((delta) => delta.type), ['summary'])
  assert.equal(deltas[0].semanticSummary.headline, 'first')
  assert.equal(deltas[0].summaryStatus, 'ready')
  deltas.length = 0
  store.setSummaryStatus('session-alpha', 'generating')
  assert.equal(deltas[0].summaryStatus, 'generating')
  assert.equal(deltas[0].semanticSummary.headline, 'first')
  store.setSummaryStatus('session-alpha', 'failed')
  assert.equal(deltas.at(-1).summaryStatus, 'failed')
  assert.equal(store.getSummary('session-alpha').current.headline, 'first')
  assert.equal(store.getSnapshot('session-alpha').semanticSummary.headline, 'first')
  store.setSummary('session-alpha', summary('second'))
  assert.equal(store.getSummary('session-alpha').previous.headline, 'first')
})

test('persisted summaries seed both cold and live tasks', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  store.seedSummaries(new Map([['session-alpha', { current: summary('restored'), previous: null, updatedAt: 2_000 }]]))
  const deltas = collect(store)
  store.ingestSession(fakeSession('session-alpha', [event('turn/start', { turn: 1 })]))
  assert.equal(deltas[0].task.semanticSummary.headline, 'restored')
  assert.equal(deltas[0].task.summaryStatus, 'ready')
  assert.equal(store.getSnapshot('session-alpha').summaryStatus, 'ready')
})

test('an ignorable plugin summary record is folded without scheduling a task event', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  const session = fakeSession('session-alpha', [event('turn/start', { turn: 1 })])
  store.ingestSession(session)
  const deltas = collect(store)
  const record = {
    type: 'plugin:task-board/summary',
    seq: 9,
    time: 2_000,
    ignorable: true,
    data: { version: 1, current: summary('from-record'), previous: null },
  }
  const classification = store.handleEvent(session, record)
  assert.deepEqual(classification, { relevant: false, important: false })
  assert.deepEqual(deltas.map((delta) => delta.type), ['summary'])
  assert.equal(deltas[0].semanticSummary.headline, 'from-record')
})

test('a disposed session stays visible as restored; an empty session is removed', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  const session = fakeSession('session-alpha', [event('turn/start', { turn: 1 })])
  store.ingestSession(session)
  store.handleDisposed(session)
  assert.equal(store.getSnapshot('session-alpha').live, false)

  const empty = fakeSession('session-empty', [], { cwd: undefined })
  store.ingestSession(empty)
  const deltas = collect(store)
  store.handleDisposed(empty)
  assert.deepEqual(deltas.map((delta) => delta.type), ['remove'])
  assert.equal(store.has('session-empty'), false)
})

test('subagent sessions are not board tasks', () => {
  const store = createTaskStore({ now: () => 3_000 })
  const session = fakeSession('session-child', [], { origin: 'subagent' })
  assert.equal(store.ingestSession(session), null)
  assert.equal(store.count(), 0)
})

test('an unavailable history is attention with a data-integrity marker', () => {
  const store = createTaskStore({ now: () => 400_000 })
  const session = {
    id: 'session-lost',
    header: header('session-lost'),
    snapshotEvents: () => { throw new Error('unreadable') },
  }
  const snapshot = store.ingestSession(session)
  assert.equal(snapshot.state, 'attention')
  assert.equal(snapshot.stateReason.code, 'history_unavailable')
  assert.equal(snapshot.freshness.historyIncomplete, true)
  assert.equal(snapshot.freshness.stale, true)
})

test('restoring a long log keeps the tail and marks history incomplete', () => {
  const event = eventFactory()
  const events = [
    event('user/message', userMessage('one')),
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('todo/write', { todos: [{ content: 'latest', status: 'in_progress' }] }),
    event('session/title', { title: 'tail title', messageSeqs: [], source: { kind: 'fallback' } }),
  ]
  const store = createTaskStore({ now: () => 3_000, maxRestoreEvents: 2 })
  const snapshot = store.ingestLog(header(), events, { live: false })
  assert.equal(snapshot.title, 'tail title')
  assert.equal(snapshot.todos[0].content, 'latest')
  assert.equal(snapshot.freshness.historyIncomplete, true)
  assert.equal(snapshot.freshness.lastEventSeq, 4)
})

test('todos are important only when their completion shape changes', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  const session = fakeSession('session-alpha', [])
  store.ingestSession(session)
  store.handleEvent(session, event('todo/write', { todos: [{ content: 'a', status: 'pending' }] }))
  const rename = store.handleEvent(session, event('todo/write', { todos: [{ content: 'b', status: 'pending' }] }))
  assert.equal(rename.important, false)
  const complete = store.handleEvent(session, event('todo/write', { todos: [{ content: 'b', status: 'completed' }] }))
  assert.equal(complete.important, true)
})

test('a duplicate in the store is ignored and the snapshot is sorted by activity', () => {
  const first = eventFactory(0, 1_000)
  const second = eventFactory(0, 5_000)
  const store = createTaskStore({ now: () => 10_000 })
  const sessionA = fakeSession('session-a', [first('turn/start', { turn: 1 })])
  const sessionB = fakeSession('session-b', [second('turn/start', { turn: 1 })])
  store.ingestSession(sessionA)
  store.ingestSession(sessionB)
  const duplicate = { type: 'turn/start', seq: 0, time: 1_000, data: { turn: 1 } }
  assert.equal(store.handleEvent(sessionA, duplicate), null)
  assert.deepEqual(store.snapshot().tasks.map((task) => task.sessionId), ['session-b', 'session-a'])
})

test('removing a task publishes remove and drops its summary', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  store.ingestSession(fakeSession('session-alpha', [event('turn/start', { turn: 1 })]))
  store.setSummary('session-alpha', summary('x'))
  const deltas = collect(store)
  store.remove('session-alpha')
  assert.deepEqual(deltas.map((delta) => delta.type), ['remove'])
  assert.equal(store.has('session-alpha'), false)
  assert.equal(store.getSummary('session-alpha').current, null)
})

test('a tool error publishes a result patch with the failed tool identity', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 3_000 })
  const session = fakeSession('session-alpha', [event('turn/start', { turn: 1 })])
  store.ingestSession(session)
  store.handleEvent(session, event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"false"}' }))
  const deltas = collect(store)
  store.handleEvent(session, event('tool/result', toolResult('c1', 'failed', true)))
  assert.equal(deltas.at(-1).type, 'patch')
  assert.equal(deltas.at(-1).patch.lastTool.ok, false)
  assert.equal(deltas.at(-1).patch.lastTool.name, 'bash')
})
