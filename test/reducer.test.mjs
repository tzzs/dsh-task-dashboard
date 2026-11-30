import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyEvent,
  buildSnapshot,
  classifyEvent,
  createSessionFacts,
  normalizeTodos,
  summarizeToolArguments,
} from '../lib/reducer.js'
import { assistantMessage, eventFactory, header, toolResult, userMessage } from './helpers.mjs'

function factsFor(events, extra = {}) {
  let facts = createSessionFacts(header('session-alpha', extra))
  for (const event of events) facts = applyEvent(facts, event)
  return facts
}

function snap(facts, now = 5_000) {
  return buildSnapshot(facts, { current: null, previous: null, status: 'idle' }, { now })
}

test('turn start and completed turn end move the card from running to continuable', () => {
  const event = eventFactory()
  const started = factsFor([event('turn/start', { turn: 1 })])
  const running = snap(started)
  assert.equal(running.state, 'running')
  assert.equal(running.activeTurn, true)
  assert.equal(running.stateReason.code, 'turn_running')

  const finished = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const done = snap(finished)
  assert.equal(done.state, 'continuable')
  assert.equal(done.stateReason.code, 'turn_completed')
  assert.equal(done.activeTurn, false)
})

test('tool call exposes the current tool and a result clears it', () => {
  const event = eventFactory()
  const events = [
    event('turn/start', { turn: 1 }),
    event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"npm test"}' }),
  ]
  const calling = snap(factsFor(events))
  assert.equal(calling.state, 'running')
  assert.equal(calling.currentTool.name, 'bash')
  assert.equal(calling.currentTool.argumentsSummary, 'npm test')
  assert.equal(calling.stateReason.code, 'tool_running')

  const finished = factsFor([
    ...events,
    event('tool/result', toolResult('c1', 'all tests passed')),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const done = snap(finished)
  assert.equal(done.currentTool, null)
  assert.equal(done.lastTool.name, 'bash')
  assert.equal(done.lastTool.ok, true)
  assert.equal(done.lastTool.summary, 'all tests passed')
  assert.match(done.deterministicSummary, /tool bash completed/)
})

test('todo writes replace the list and expose counts without a percentage', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('todo/write', { todos: [
      { content: 'read spec', status: 'completed' },
      { content: 'build reducer', status: 'completed' },
      { content: 'write tests', status: 'in_progress' },
      { content: 'open PR', status: 'pending' },
    ] }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.todos.length, 4)
  assert.equal(snapshot.todos[2].status, 'in_progress')
  assert.match(snapshot.deterministicSummary, /todos 2\/4/)
  assert.equal(JSON.stringify(snapshot).includes('percent'), false)
  assert.equal(normalizeTodos([{ content: '  x  ', status: 'nope' }])[0].status, 'pending')
})

test('a turn can end while a background job still runs', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('job/registered', { jobId: 'job-1', owner: 'session-alpha', kind: 'bash', label: 'sleep 60', startedAt: 2_000 }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.state, 'background')
  assert.equal(snapshot.stateReason.code, 'jobs_running')
  assert.equal(snapshot.jobs.length, 1)
  assert.equal(snapshot.jobs[0].settled, false)
  assert.equal(snapshot.jobs[0].status, 'running')
})

test('a job settlement after turn end moves the card to its terminal state', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('job/registered', { jobId: 'job-1', kind: 'bash', label: 'sleep 60', startedAt: 2_000 }),
    event('job/settled', {
      jobId: 'job-1', kind: 'bash', label: 'sleep 60', startedAt: 2_000,
      finishedAt: 3_000, status: 'completed', cause: 'producer', producerReported: true,
    }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.state, 'continuable')
  assert.equal(snapshot.jobs[0].settled, true)
  assert.equal(snapshot.jobs[0].status, 'completed')
})

test('a missing settlement stays incomplete and is never inferred as completed', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('job/registered', { jobId: 'job-1', kind: 'bash', label: 'long task', startedAt: 2_000 }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.jobs[0].settled, false)
  assert.equal(snapshot.jobs[0].status, 'running')
  assert.equal(snapshot.state, 'background')
  assert.doesNotMatch(snapshot.deterministicSummary, /completed job|job completed/)
})

test('a failed job is attention even when its turn completed', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('job/registered', { jobId: 'job-1', kind: 'bash', label: 'build', startedAt: 2_000 }),
    event('job/settled', {
      jobId: 'job-1', kind: 'bash', label: 'build', startedAt: 2_000,
      finishedAt: 3_000, status: 'failed', cause: 'producer', producerReported: true,
    }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.state, 'attention')
  assert.equal(snapshot.stateReason.code, 'job_failed')
  assert.equal(snapshot.stateReason.jobLabel, 'build')
})

test('duplicate events never regress state', () => {
  const event = eventFactory()
  const start = event('turn/start', { turn: 1 })
  const end = event('turn/end', { turn: 1, reason: { kind: 'completed' } })
  let facts = factsFor([start, end])
  const before = facts
  facts = applyEvent(facts, start)
  assert.equal(facts, before)
  assert.equal(snap(facts).state, 'continuable')
})

test('a forward sequence gap marks history incomplete, and an older event is ignored', () => {
  const event = eventFactory()
  let facts = createSessionFacts(header())
  facts = applyEvent(facts, event('turn/start', { turn: 1 }))
  const gap = { type: 'turn/end', seq: 5, time: 2_000, data: { turn: 1, reason: { kind: 'completed' } } }
  facts = applyEvent(facts, gap)
  assert.equal(facts.lastEventSeq, 5)
  assert.equal(facts.historyIncomplete, true)
  const stale = applyEvent(facts, { type: 'turn/start', seq: 4, time: 1_900, data: { turn: 2 } })
  assert.equal(stale, facts)
  assert.equal(snap(facts).freshness.historyIncomplete, true)
})

test('turn failures and blocks are attention with distinct reasons', () => {
  const cases = [
    ['error', 'turn_error'],
    ['blocked', 'turn_blocked'],
    ['max-tokens', 'turn_max_tokens'],
    ['interrupted', 'turn_interrupted'],
  ]
  for (const [kind, code] of cases) {
    const event = eventFactory()
    const facts = factsFor([
      event('turn/start', { turn: 2 }),
      event('turn/end', { turn: 2, reason: { kind } }),
    ])
    const snapshot = snap(facts)
    assert.equal(snapshot.state, 'attention', kind)
    assert.equal(snapshot.stateReason.code, code, kind)
  }
})

test('an explicit cancellation ends the session when no job is running', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.state, 'ended')
  assert.equal(snapshot.stateReason.code, 'turn_cancelled')
})

test('an explicit cancellation with a running job remains background execution', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } }),
    event('job/registered', { jobId: 'job-1', kind: 'bash', label: 'still running', startedAt: 2_000 }),
  ])
  assert.equal(snap(facts).state, 'background')
})

test('a tool failure after the turn ends is attention; during the turn it is still running', () => {
  const event = eventFactory()
  const during = factsFor([
    event('turn/start', { turn: 1 }),
    event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"false"}' }),
    event('tool/result', toolResult('c1', 'command failed', true)),
  ])
  assert.equal(snap(during).state, 'running')

  const after = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('tool/call', { turn: 1, step: 1, callId: 'c2', name: 'bash', arguments: '{"command":"false"}' }, 3_000),
    event('tool/result', toolResult('c2', 'command failed', true), 3_100),
  ])
  const snapshot = snap(after)
  assert.equal(snapshot.state, 'attention')
  assert.equal(snapshot.stateReason.code, 'tool_failed')
})

test('an empty session is continuable and has a stable fallback title', () => {
  const snapshot = snap(createSessionFacts(header()))
  assert.equal(snapshot.state, 'continuable')
  assert.equal(snapshot.stateReason.code, 'empty')
  assert.equal(snapshot.title, 'Session alpha')
  assert.equal(snapshot.todos.length, 0)
})

test('the latest title event wins over the user-goal fallback', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('user/message', userMessage('build the board')),
    event('session/title', { title: 'Board MVP', messageSeqs: [0], source: { kind: 'fallback' } }),
  ])
  assert.equal(snap(facts).title, 'Board MVP')
})

test('the first user message names a title-less session', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('user/message', userMessage('Fix the build first')),
    event('user/message', userMessage('Then add a regression test')),
  ])
  assert.equal(snap(facts).title, 'Fix the build first')
  assert.equal(facts.firstUserGoal, 'Fix the build first')
  assert.equal(facts.lastUserGoal, 'Then add a regression test')
})

test('a titled session keeps its title regardless of later user messages', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('session/title', { title: 'Release 0.3.0', messageSeqs: [], source: { kind: 'fallback' } }),
    event('user/message', userMessage('thanks, now something else entirely')),
  ])
  assert.equal(snap(facts).title, 'Release 0.3.0')
})

test('unknown events advance the sequence without changing the card', () => {
  const event = eventFactory()
  let facts = createSessionFacts(header())
  const before = snap(facts)
  facts = applyEvent(facts, event('plugin:other/thing', { x: 1 }))
  assert.equal(facts.lastEventSeq, 0)
  const after = snap(facts)
  assert.deepEqual(after.todos, before.todos)
  assert.equal(after.state, before.state)
})

test('stale freshness uses the injected clock', () => {
  const facts = factsFor([], { createdAt: 1_000 })
  const fresh = buildSnapshot(facts, {}, { now: 1_000 + 60_000, staleMs: 5 * 60_000 })
  assert.equal(fresh.freshness.stale, false)
  const stale = buildSnapshot(facts, {}, { now: 1_000 + 6 * 60_000, staleMs: 5 * 60_000 })
  assert.equal(stale.freshness.stale, true)
})

test('summary state keeps the previous summary visible while generating and after failure', () => {
  const facts = createSessionFacts(header())
  const previous = {
    headline: 'old', progress: 'old progress', currentAction: 'old action',
    risk: null, nextStep: null, confidence: 'high', generatedAt: 1, basedOnEventSeq: 0,
  }
  const generating = buildSnapshot(facts, { current: previous, previous: null, status: 'generating' }, { now: 2_000 })
  assert.equal(generating.summaryStatus, 'generating')
  assert.equal(generating.semanticSummary.headline, 'old')
  const failed = buildSnapshot(facts, { current: previous, previous: null, status: 'failed' }, { now: 2_000 })
  assert.equal(failed.summaryStatus, 'failed')
  assert.equal(failed.semanticSummary.headline, 'old')
  const idle = buildSnapshot(facts, { current: null, previous: null, status: 'ready' }, { now: 2_000 })
  assert.equal(idle.summaryStatus, 'idle')
  assert.equal(idle.semanticSummary, null)
})

test('tool argument summaries prefer the human description and stay bounded', () => {
  assert.equal(summarizeToolArguments('{"command":"npm test","description":"run tests"}'), 'run tests')
  assert.equal(summarizeToolArguments('not json'), 'not json')
  assert.equal(Array.from(summarizeToolArguments(JSON.stringify({ command: 'x'.repeat(400) }))).length, 160)
})

test('event classification marks only the spec important events as immediate', () => {
  assert.equal(classifyEvent({ type: 'turn/start' }).important, true)
  assert.equal(classifyEvent({ type: 'turn/end' }).important, true)
  assert.equal(classifyEvent({ type: 'job/registered' }).important, true)
  assert.equal(classifyEvent({ type: 'job/settled' }).important, true)
  assert.equal(classifyEvent({ type: 'todo/write' }).important, true)
  assert.equal(classifyEvent({ type: 'tool/result', data: { message: { isError: true } } }).important, true)
  assert.equal(classifyEvent({ type: 'tool/call' }).important, false)
  assert.equal(classifyEvent({ type: 'assistant/message' }).important, false)
  assert.equal(classifyEvent({ type: 'plugin:other/x' }).relevant, false)
})

test('assistant excerpts are bounded and secrets are redacted before they enter a card', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('assistant/message', {
      turn: 1, step: 1, stream: [],
      message: assistantMessage(`token=${'a'.repeat(40)} ${'x'.repeat(900)}`),
    }),
  ])
  assert.equal(facts.lastAssistant.includes('a'.repeat(40)), false)
  assert.ok(Array.from(facts.lastAssistant).length <= 500)
})

test('a resolved error stops being a current error for the summary prompt', () => {
  const event = eventFactory()
  let tool = factsFor([
    event('turn/start', { turn: 1 }),
    event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: '{"command":"false"}' }),
    event('tool/result', toolResult('c1', 'failed', true)),
  ])
  assert.equal(tool.lastError.kind, 'tool')
  tool = applyEvent(tool, event('tool/result', toolResult('c2', 'ok')))
  assert.equal(tool.lastError, null)

  let turn = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'error', error: { code: 'X', message: 'bad' } } }),
  ])
  assert.equal(turn.lastError.kind, 'turn')
  turn = applyEvent(turn, event('turn/start', { turn: 2 }))
  assert.equal(turn.lastError, null)

  let job = factsFor([
    event('job/registered', { jobId: 'j1', kind: 'bash', label: 'one', startedAt: 1_000 }),
    event('job/settled', { jobId: 'j1', kind: 'bash', label: 'one', startedAt: 1_000, finishedAt: 2_000, status: 'failed', cause: 'producer', producerReported: true }),
  ])
  assert.equal(job.lastError.kind, 'job')
  job = applyEvent(job, event('job/settled', { jobId: 'j2', kind: 'bash', label: 'two', startedAt: 2_000, finishedAt: 3_000, status: 'completed', cause: 'producer', producerReported: true }))
  assert.equal(job.lastError, null)
})

test('the latest settled job decides attention while older failures stay visible', () => {
  const event = eventFactory()
  const facts = factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event('job/registered', { jobId: 'j1', kind: 'bash', label: 'old failure', startedAt: 2_000 }),
    event('job/settled', { jobId: 'j1', kind: 'bash', label: 'old failure', startedAt: 2_000, finishedAt: 3_000, status: 'failed', cause: 'producer', producerReported: true }),
    event('job/registered', { jobId: 'j2', kind: 'bash', label: 'new success', startedAt: 3_500 }),
    event('job/settled', { jobId: 'j2', kind: 'bash', label: 'new success', startedAt: 3_500, finishedAt: 4_000, status: 'completed', cause: 'producer', producerReported: true }),
  ])
  const snapshot = snap(facts)
  assert.equal(snapshot.state, 'continuable')
  assert.equal(snapshot.jobs.length, 2)
  assert.equal(snapshot.jobs.some((job) => job.status === 'failed'), true)
  assert.equal(facts.lastError, null)
})
