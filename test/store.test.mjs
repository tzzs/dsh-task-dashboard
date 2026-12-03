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
    type: 'plugin:task-dashboard/summary',
    seq: 9,
    time: 2_000,
    ignorable: true,
    data: { version: 1, current: summary('from-record'), previous: null },
  }
  const classification = store.handleEvent(session, record)
  assert.deepEqual(classification, { relevant: false, important: false })
  assert.deepEqual(deltas.map((delta) => delta.type), ['patch', 'summary'])
  assert.equal(deltas.at(-1).semanticSummary.headline, 'from-record')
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

test('disposing a session mid-turn clears the phantom tool and marks the turn interrupted', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 5_000 })
  const session = fakeSession('session-alpha', [
    event('turn/start', { turn: 1 }),
    event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"sleep 60"}' }),
  ])
  store.ingestSession(session)
  store.handleDisposed(session)
  const snapshot = store.getSnapshot('session-alpha')
  assert.equal(snapshot.state, 'attention')
  assert.equal(snapshot.stateReason.code, 'turn_interrupted')
  assert.equal(snapshot.currentTool, null)
  assert.equal(snapshot.live, false)
})

test('a final summary is needed only when the last summary is behind the facts', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 5_000 })
  const session = fakeSession('session-alpha', [
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  store.ingestSession(session)
  assert.equal(store.needsFinalSummary('session-alpha'), true)
  store.setSummary('session-alpha', {
    headline: 'done', progress: 'done', currentAction: 'done', risk: null, nextStep: null,
    confidence: 'high', generatedAt: 2_000, basedOnEventSeq: 1,
  })
  assert.equal(store.needsFinalSummary('session-alpha'), false)
  store.handleEvent(session, event('assistant/message', {
    turn: 1, step: 1, stream: [],
    message: { role: 'assistant', content: [{ type: 'text', text: 'more' }], source: { kind: 'model', provider: 'x', model: 'y' } },
  }))
  assert.equal(store.needsFinalSummary('session-alpha'), true)
})

test('an archived session is ended regardless of its last turn', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 5_000, isArchived: (id) => id === 'session-alpha' })
  store.ingestSession(fakeSession('session-alpha', [event('turn/start', { turn: 1 })]))
  assert.equal(store.getSnapshot('session-alpha').state, 'ended')
  assert.equal(store.getSnapshot('session-alpha').stateReason.code, 'archived')
  store.setArchived('session-alpha', false)
  assert.equal(store.getSnapshot('session-alpha').state, 'running')
  store.setArchived('session-alpha', true)
  assert.equal(store.getSnapshot('session-alpha').state, 'ended')
})

test('a summary record runs through the sequence guard and cannot regress a newer task', () => {
  const event = eventFactory()
  const store = createTaskStore({ now: () => 5_000 })
  const session = fakeSession('session-alpha', [
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  store.ingestSession(session)
  const record = {
    type: 'plugin:task-dashboard/summary', seq: 9, time: 9_000, ignorable: true,
    data: { version: 1, current: summary('from-record'), previous: null },
  }
  store.handleEvent(session, record)
  assert.equal(store.getFacts('session-alpha').lastEventSeq, 9)
  const ignore = store.handleEvent(session, { type: 'turn/start', seq: 2, time: 2_000, data: { turn: 2 } })
  assert.equal(ignore, null)
  assert.equal(store.getSnapshot('session-alpha').state, 'continuable')
  const duplicate = store.handleEvent(session, { ...record, data: { version: 1, current: summary('newer'), previous: null } })
  assert.equal(duplicate, null)
  assert.equal(store.getSummary('session-alpha').current.headline, 'from-record')
})

test('a truncated restore keeps the title and goal from the dropped prefix', () => {
  const event = eventFactory()
  const events = [
    event('session/title', { title: 'Long task', messageSeqs: [], source: { kind: 'fallback' } }),
    event('user/message', userMessage('earliest goal')),
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ]
  const store = createTaskStore({ now: () => 5_000, maxRestoreEvents: 2 })
  const snapshot = store.ingestLog(header(), events, { live: false })
  assert.equal(snapshot.title, 'Long task')
  assert.equal(store.getFacts('session-alpha')?.firstUserGoal, 'earliest goal')
  assert.equal(store.getFacts('session-alpha')?.lastUserGoal, 'earliest goal')
  assert.equal(snapshot.freshness.historyIncomplete, true)
  assert.equal(snapshot.state, 'continuable')
})

test('a truncated restore uses the earliest user message for the title', () => {
  const event = eventFactory()
  const events = [
    event('user/message', userMessage('first request')),
    event('user/message', userMessage('second request')),
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ]
  const store = createTaskStore({ now: () => 5_000, maxRestoreEvents: 2 })
  const snapshot = store.ingestLog(header(), events, { live: false })
  assert.equal(snapshot.title, 'first request')
  assert.equal(store.getFacts('session-alpha')?.firstUserGoal, 'first request')
  assert.equal(store.getFacts('session-alpha')?.lastUserGoal, 'second request')
})

test('a restore whose first message sits in the kept tail still titles from it', () => {
  const event = eventFactory()
  const events = [
    event('turn/start', { turn: 1 }),
    event('user/message', userMessage('only request')),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ]
  const store = createTaskStore({ now: () => 5_000, maxRestoreEvents: 2 })
  const snapshot = store.ingestLog(header(), events, { live: false })
  assert.equal(snapshot.title, 'only request')
})

test('a live reader that disappears is reported as unavailable, not as an empty session', () => {
  const store = createTaskStore({ now: () => 5_000 })
  const session = { id: 'session-alpha', header: header('session-alpha') }
  const snapshot = store.ingestSession(session)
  assert.equal(snapshot.state, 'attention')
  assert.equal(snapshot.stateReason.code, 'history_unavailable')
  assert.equal(snapshot.freshness.historyIncomplete, true)
})
