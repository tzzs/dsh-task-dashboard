import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSnapshot, createSessionFacts, applyEvent } from '../lib/reducer.js'
import {
  SYSTEM_PROMPT,
  buildSummaryInput,
  buildUserPrompt,
  selectJobs,
  selectTodos,
} from '../lib/summary/prompt.js'
import { eventFactory, header, toolResult, userMessage } from './helpers.mjs'

function buildFacts(events) {
  let facts = createSessionFacts(header())
  for (const event of events) facts = applyEvent(facts, event)
  return facts
}

function example() {
  const event = eventFactory()
  const facts = buildFacts([
    event('user/message', userMessage('Build the task board and summarize every session.')),
    event('turn/start', { turn: 3 }),
    event('todo/write', { todos: [
      { content: 'write reducer', status: 'completed' },
      { content: 'write summary service', status: 'in_progress' },
      { content: 'polish client', status: 'pending' },
    ] }),
    event('tool/call', { turn: 3, step: 2, callId: 'c1', name: 'bash', arguments: '{"description":"run tests","command":"npm test"}' }),
    event('tool/result', toolResult('c1', 'ok')),
    event('job/registered', { jobId: 'j1', kind: 'bash', label: 'vite preview', startedAt: 2_000 }),
  ])
  return { facts, snapshot: buildSnapshot(facts, { current: null, previous: null, status: 'idle' }, { now: 5_000 }) }
}

test('the model input carries the goal, state, todos, jobs, and recent events', () => {
  const { facts, snapshot } = example()
  const input = buildSummaryInput(snapshot, facts)
  assert.match(input.goal, /task board/)
  assert.equal(input.state, 'running')
  assert.equal(input.position.turn, 3)
  assert.equal(input.todos.counts.total, 3)
  assert.equal(input.todos.counts.completed, 1)
  assert.equal(input.todos.items[0].status, 'in_progress')
  assert.equal(input.jobs[0].kind, 'bash')
  assert.equal(input.jobs[0].settled, false)
  assert.ok(input.recentEvents.length <= 8)
  assert.equal(input.todos.items.some((todo) => todo.content.includes('write reducer')), true)
  const prompt = buildUserPrompt(input)
  assert.ok(prompt.includes('<facts>'))
  assert.ok(prompt.includes('Build the task board'))
  assert.ok(prompt.includes('write summary service'))
  assert.ok(prompt.includes('vite preview'))
  assert.equal(prompt.includes('percent'), false)
})

test('the previous summary is included for continuity', () => {
  const { facts, snapshot } = example()
  const previous = {
    headline: 'Earlier work', progress: 'Earlier progress', currentAction: 'Earlier action',
    risk: 'Earlier risk', nextStep: null, confidence: 'medium',
  }
  const input = buildSummaryInput(snapshot, facts, previous)
  assert.equal(input.previousSummary.headline, 'Earlier work')
  assert.equal(input.previousSummary.risk, 'Earlier risk')
})

test('todo selection keeps active work, then pending, then recent completions', () => {
  const todos = [
    ...Array.from({ length: 4 }, (_, i) => ({ content: `done-${i}`, status: 'completed' })),
    ...Array.from({ length: 8 }, (_, i) => ({ content: `wait-${i}`, status: 'pending' })),
    { content: 'active', status: 'in_progress' },
  ]
  const selected = selectTodos(todos)
  assert.equal(selected.items.length, 9)
  assert.equal(selected.items[0].content, 'active')
  assert.equal(selected.items[1].status, 'pending')
  assert.equal(selected.items.at(-1).status, 'completed')
  assert.equal(selected.truncated, true)
  assert.equal(selected.counts.total, 13)
})

test('job selection shows running and failed jobs before settled successes', () => {
  const jobs = [
    { id: '1', kind: 'bash', label: 'done', status: 'completed', settled: true },
    { id: '2', kind: 'bash', label: 'failed', status: 'failed', settled: true },
    { id: '3', kind: 'bash', label: 'running', status: 'running', settled: false },
  ]
  const selected = selectJobs(jobs)
  assert.deepEqual(selected.map((job) => job.label), ['running', 'failed', 'done'])
  assert.equal(selected[0].settled, false)
})

test('bounded fields stay within the configured limits', () => {
  const event = eventFactory()
  const facts = buildFacts([
    event('user/message', userMessage(`token=pw12345 ${'g'.repeat(2_000)}`)),
    event('turn/start', { turn: 1 }),
    event('assistant/message', {
      turn: 1, step: 1, stream: [],
      message: { role: 'assistant', content: [{ type: 'text', text: 'a'.repeat(2_000) }], source: { kind: 'model', provider: 'x', model: 'y' } },
    }),
    event('tool/call', { turn: 1, step: 1, callId: 'c1', name: 'bash', arguments: JSON.stringify({ command: 'x'.repeat(2_000) }) }),
    event('tool/result', toolResult('c1', 'r'.repeat(2_000))),
    event('todo/write', { todos: Array.from({ length: 80 }, (_, i) => ({ content: `todo ${i}`, status: i === 0 ? 'in_progress' : 'pending' })) }),
  ])
  const snapshot = buildSnapshot(facts, { current: null, previous: null, status: 'idle' }, { now: 5_000 })
  const input = buildSummaryInput(snapshot, facts)
  assert.ok(input.goal.length <= 500)
  assert.ok(input.assistantExcerpt.length <= 500)
  assert.ok(input.currentTool === null)
  assert.ok(input.lastTool.result.length <= 240)
  assert.ok(input.todos.items.length <= 12)
  const prompt = buildUserPrompt(input)
  assert.ok(prompt.length <= 12_000 + 2_000)
  assert.equal(prompt.includes('pw12345'), false)
})

test('the system prompt states every required rule', () => {
  for (const phrase of [
    'Use only the facts', 'Do not invent', 'percentage', 'settled', 'confidence',
    'secrets', 'JSON object', 'headline', 'progress', 'currentAction', 'nextStep',
  ]) {
    assert.ok(SYSTEM_PROMPT.includes(phrase), phrase)
  }
})

test('incomplete history is visible to the model and the prompt lowers confidence', () => {
  const facts = createSessionFacts(header(), { historyIncomplete: true })
  const snapshot = buildSnapshot(facts, { current: null, previous: null, status: 'idle' }, { now: 5_000 })
  const input = buildSummaryInput(snapshot, facts)
  assert.equal(input.freshness.historyIncomplete, true)
  assert.equal(input.freshness.lastEventSeq, -1)
  assert.ok(SYSTEM_PROMPT.includes('historyIncomplete'))
})
