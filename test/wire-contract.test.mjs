/**
 * The wire contract between the Host and the browser, as executable assertions.
 *
 * The shape of a task, the shape of a summary, the frame names, the route
 * paths, and the shipped bounds used to live in a markdown table. A consumer
 * of this package cannot read that table, so the table drifted. These tests
 * are the table.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { LIMITS, ROUTES, STATES, STATE_ORDER, SUMMARY_STATUSES } from '../lib/constants.js'
import { buildSnapshot, createSessionFacts, applyEvent } from '../lib/reducer.js'
import { parseSummaryOutput, sanitizeSummary } from '../lib/summary/parse.js'
import { MAX_COLD_SESSIONS } from '../lib/restore.js'
import { eventFactory, header } from './helpers.mjs'

const TASK_KEYS = [
  'sessionId', 'title', 'projectPath', 'agentId', 'state', 'stateReason',
  'startedAt', 'lastActiveAt', 'activeTurn', 'turn', 'step',
  'currentTool', 'lastTool', 'todos', 'jobs',
  'deterministicSummary', 'semanticSummary', 'summaryStatus',
  'freshness', 'live',
]

/** Every state reason the reducer can produce, in the order it decides them. */
const REASON_CODES = [
  'archived',
  'history_unavailable',
  'turn_error',
  'turn_blocked',
  'turn_max_tokens',
  'turn_interrupted',
  'job_failed',
  'tool_failed',
  'tool_running',
  'turn_running',
  'jobs_running',
  'turn_cancelled',
  'session_forked',
  'turn_completed',
  'empty',
]

function factsFor(events) {
  let facts = createSessionFacts(header('session-alpha'))
  for (const event of events) facts = applyEvent(facts, event)
  return facts
}

test('a task carries exactly the fields the browser client reads', () => {
  const facts = factsFor([eventFactory()('turn/start', { turn: 1 })])
  const snapshot = buildSnapshot(facts, { current: null, previous: null, status: 'idle' }, { now: 5_000 })
  assert.deepEqual(Object.keys(snapshot).sort(), [...TASK_KEYS].sort())
  assert.deepEqual(Object.keys(snapshot.freshness).sort(), ['historyIncomplete', 'lastEventSeq', 'stale'])
  assert.equal(Object.keys(snapshot.stateReason).length >= 1, true)
})

test('the state vocabulary and the board order are the five shipped states', () => {
  assert.deepEqual(Object.keys(STATES).sort(), ['attention', 'background', 'continuable', 'ended', 'running'])
  assert.deepEqual(STATE_ORDER, ['running', 'attention', 'background', 'continuable', 'ended'])
  assert.deepEqual([...SUMMARY_STATUSES], ['idle', 'queued', 'generating', 'ready', 'failed'])
})

test('the summary carries the six model fields plus its generation metadata', () => {
  const parsed = parseSummaryOutput(JSON.stringify({
    headline: 'Working', progress: 'Half done', currentAction: 'Testing',
    risk: null, nextStep: null, confidence: 'high',
  }))
  assert.deepEqual(Object.keys(parsed).sort(), ['confidence', 'currentAction', 'headline', 'nextStep', 'progress', 'risk'])
  const stored = sanitizeSummary({ ...parsed, generatedAt: 1, basedOnEventSeq: 2, extra: 'ignored' })
  assert.equal(stored.generatedAt, 1)
  assert.equal(stored.basedOnEventSeq, 2)
  assert.equal(stored.extra, undefined)
})

test('every state reason the reducer can produce is reachable', () => {
  const event = eventFactory()
  const ended = (kind) => factsFor([
    event('turn/start', { turn: 1 }),
    event('turn/end', { turn: 1, reason: { kind } }),
  ])
  const cases = [
    [buildSnapshot(factsFor([]), null, { now: 1 }), 'empty'],
    [buildSnapshot(ended('completed'), null, { now: 1 }), 'turn_completed'],
    [buildSnapshot(ended('aborted'), null, { now: 1 }), 'turn_cancelled'],
    [buildSnapshot(ended('forked'), null, { now: 1 }), 'session_forked'],
    [buildSnapshot(ended('error'), null, { now: 1 }), 'turn_error'],
    [buildSnapshot(ended('blocked'), null, { now: 1 }), 'turn_blocked'],
    [buildSnapshot(ended('max-tokens'), null, { now: 1 }), 'turn_max_tokens'],
    [buildSnapshot(ended('interrupted'), null, { now: 1 }), 'turn_interrupted'],
  ]
  for (const [snapshot, code] of cases) {
    assert.equal(snapshot.stateReason.code, code, code)
    assert.equal(REASON_CODES.includes(code), true, `${code} is not in the reason vocabulary`)
  }
})

test('the shipped bounds are the ones the contract promises', () => {
  assert.equal(LIMITS.toolArgumentChars, 160)
  assert.equal(LIMITS.toolResultChars, 240)
  assert.equal(LIMITS.assistantChars, 500)
  assert.equal(LIMITS.userGoalChars, 500)
  assert.equal(LIMITS.maxTodos, 200)
  assert.equal(LIMITS.maxJobs, 100)
  assert.equal(LIMITS.maxRecentEvents, 8)
  assert.equal(LIMITS.summaryInputChars, 12000)
  assert.equal(LIMITS.summaryMaxOutputTokens, 2000)
  assert.equal(LIMITS.summaryTimeoutMs, 30000)
  assert.equal(LIMITS.httpBodyBytes, 16 * 1024)
  assert.equal(LIMITS.persistMaxSessions, 200)
  assert.equal(LIMITS.maxRestoreEvents, 2000)
  assert.equal(MAX_COLD_SESSIONS, 50)
  assert.equal(LIMITS.sseHeartbeatMs, 20000)
  assert.equal(LIMITS.sseMaxClients, 20)
  assert.equal(LIMITS.sseMaxBufferedBytes, 1000000)
  assert.equal(LIMITS.summaryDebounceMs, 25000)
  assert.equal(LIMITS.summaryEventThreshold, 6)
  assert.equal(LIMITS.summaryMinIntervalMs, 20000)
  assert.equal(LIMITS.summaryFailureBackoffMs, 60000)
  assert.equal(LIMITS.summaryMaxConcurrent, 2)
  assert.equal(LIMITS.watchMaxIssues, 30)
  assert.equal(LIMITS.watchMaxPrs, 30)
  assert.equal(LIMITS.watchRefreshMs, 600000)
})

test('every route lives under the plugin prefix and the set is complete', () => {
  const paths = Object.values(ROUTES)
  assert.equal(paths.length, 9)
  for (const path of paths) assert.match(path, /^\/task-dashboard\/[a-z/]+$/)
  assert.deepEqual([...paths].sort(), [
    '/task-dashboard/events',
    '/task-dashboard/state',
    '/task-dashboard/summary',
    '/task-dashboard/watch',
    '/task-dashboard/watch/refresh',
    '/task-dashboard/watch/repos',
    '/task-dashboard/watch/settings',
    '/task-dashboard/watch/start',
    '/task-dashboard/watch/verify',
  ])
})
