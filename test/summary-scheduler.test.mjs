import assert from 'node:assert/strict'
import test from 'node:test'
import { createSummaryScheduler } from '../lib/summary/scheduler.js'
import { deferred, fakeTimers, flush } from './helpers.mjs'

function harness(overrides = {}) {
  const clock = fakeTimers()
  const calls = []
  const statuses = []
  const summaries = []
  const errors = []
  const scheduler = createSummaryScheduler({
    summarize: overrides.summarize ?? (async ({ sessionId }) => {
      calls.push(sessionId)
      return { headline: sessionId, progress: 'ok', currentAction: 'work', risk: null, nextStep: null, confidence: 'high' }
    }),
    getSnapshot: (sessionId) => ({ sessionId, freshness: { lastEventSeq: 0 } }),
    getFacts: (sessionId) => ({ sessionId }),
    onStatus: overrides.onStatus ?? ((sessionId, status) => statuses.push([sessionId, status])),
    onSummary: overrides.onSummary ?? ((sessionId, summary) => summaries.push([sessionId, summary])),
    onError: overrides.onError ?? ((sessionId, code) => errors.push([sessionId, code])),
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    now: clock.now,
    debounceMs: 1_000,
    eventThreshold: 6,
    minIntervalMs: 0,
    failureBackoffMs: 0,
    maxConcurrent: 2,
    timeoutMs: 5_000,
    ...overrides.options,
  })
  return { scheduler, clock, calls, statuses, summaries, errors }
}

const important = { relevant: true, important: true }
const ordinary = { relevant: true, important: false }

test('an important event starts one request immediately and reports queued then generating', async () => {
  const { scheduler, calls, statuses, summaries } = harness()
  scheduler.note('a', important)
  assert.deepEqual(statuses, [['a', 'queued']])
  await flush()
  assert.deepEqual(calls, ['a'])
  assert.deepEqual(statuses, [['a', 'queued'], ['a', 'generating']])
  assert.equal(summaries.length, 1)
  assert.equal(scheduler.statusOf('a'), 'ready')
})

test('ordinary events wait for the debounce window or the event threshold', async () => {
  const { scheduler, clock, calls } = harness()
  for (let index = 0; index < 5; index += 1) scheduler.note('a', ordinary)
  await flush()
  assert.equal(calls.length, 0)
  clock.advance(999)
  await flush()
  assert.equal(calls.length, 0)
  clock.advance(1)
  await flush()
  assert.deepEqual(calls, ['a'])

  const second = harness()
  for (let index = 0; index < 6; index += 1) second.scheduler.note('b', ordinary)
  await flush()
  assert.deepEqual(second.calls, ['b'])
})

test('automatic refreshes respect the minimum interval and still update active work', async () => {
  const pending = [deferred(), deferred()]
  const calls = []
  const { scheduler, clock } = harness({
    options: { minIntervalMs: 20_000 },
    summarize: async () => {
      calls.push(true)
      return pending[calls.length - 1].promise
    },
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(calls.length, 1)
  scheduler.note('a', important)
  pending[0].resolve({ headline: 'first' })
  await flush()
  assert.equal(calls.length, 1)
  clock.advance(19_999)
  await flush()
  assert.equal(calls.length, 1)
  clock.advance(1)
  await flush()
  assert.equal(calls.length, 2)
  pending[1].resolve({ headline: 'second' })
  await flush()
  scheduler.dispose()
})

test('failed summaries back off before another automatic attempt', async () => {
  const calls = []
  const { scheduler, clock, statuses } = harness({
    options: { minIntervalMs: 20_000, failureBackoffMs: 60_000 },
    summarize: async () => {
      calls.push(true)
      if (calls.length === 1) throw Object.assign(new Error('parse'), { code: 'invalid_json' })
      return { headline: 'recovered' }
    },
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(calls.length, 1)
  assert.deepEqual(statuses.at(-1), ['a', 'failed'])
  scheduler.note('a', important)
  await flush()
  assert.equal(calls.length, 1)
  clock.advance(59_999)
  await flush()
  assert.equal(calls.length, 1)
  clock.advance(1)
  await flush()
  assert.equal(calls.length, 2)
  assert.equal(scheduler.statusOf('a'), 'ready')
  scheduler.dispose()
})

test('a manual retry bypasses the failure backoff', async () => {
  const calls = []
  const { scheduler } = harness({
    options: { failureBackoffMs: 60_000 },
    summarize: async () => {
      calls.push(true)
      if (calls.length === 1) throw Object.assign(new Error('parse'), { code: 'invalid_json' })
      return { headline: 'recovered' }
    },
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(scheduler.request('a', { manual: true }), 'queued')
  await flush()
  assert.equal(calls.length, 2)
  assert.equal(scheduler.statusOf('a'), 'ready')
  scheduler.dispose()
})

test('one session never overlaps requests, and a dirty flag starts a second pass', async () => {
  const pending = [deferred(), deferred()]
  const calls = []
  const { scheduler, summaries } = harness({
    summarize: async ({ sessionId }) => {
      calls.push(sessionId)
      return pending[calls.length - 1].promise
    },
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(calls.length, 1)
  scheduler.note('a', important)
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(scheduler.statusOf('a'), 'generating')
  pending[0].resolve({ headline: 'first' })
  await flush()
  assert.equal(calls.length, 2)
  assert.equal(scheduler.statusOf('a'), 'generating')
  pending[1].resolve({ headline: 'second' })
  await flush()
  assert.equal(summaries.length, 2)
  assert.equal(summaries.at(-1)[1].headline, 'second')
})

test('ordinary events during a run mark the session dirty without overlapping', async () => {
  const pending = [deferred(), deferred()]
  const calls = []
  const { scheduler } = harness({
    summarize: async ({ sessionId }) => {
      calls.push(sessionId)
      return pending[calls.length - 1].promise
    },
  })
  scheduler.note('a', important)
  await flush()
  for (let index = 0; index < 6; index += 1) scheduler.note('a', ordinary)
  await flush()
  assert.equal(calls.length, 1)
  pending[0].resolve({ headline: 'first' })
  await flush()
  assert.equal(calls.length, 2)
  pending[1].resolve({ headline: 'second' })
  await flush()
})

test('failures are reported as failed and never call the summary sink', async () => {
  const error = Object.assign(new Error('boom'), { code: 'provider_error' })
  const { scheduler, statuses, summaries, errors } = harness({
    summarize: async () => { throw error },
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(summaries.length, 0)
  assert.deepEqual(errors, [['a', 'provider_error']])
  assert.deepEqual(statuses, [['a', 'queued'], ['a', 'generating'], ['a', 'failed']])
  assert.equal(scheduler.statusOf('a'), 'failed')
})

test('a summary sink failure becomes a failed state instead of a stuck generating state', async () => {
  const { scheduler, statuses } = harness({
    onSummary: () => { throw new Error('sink failed') },
  })
  scheduler.note('a', important)
  await flush()
  assert.deepEqual(statuses.at(-1), ['a', 'failed'])
  assert.equal(scheduler.statusOf('a'), 'failed')
})

test('dispose aborts in-flight work and clears scheduled timers', async () => {
  let aborted = false
  const { scheduler, clock, statuses } = harness({
    summarize: async ({ sessionId }, signal) => {
      await new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => { aborted = true; reject(signal.reason) }, { once: true })
      })
      return { headline: sessionId }
    },
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(scheduler.activeCount(), 1)
  scheduler.note('b', ordinary)
  assert.equal(clock.pending() > 0, true)
  scheduler.dispose()
  await flush()
  assert.equal(aborted, true)
  assert.equal(clock.pending(), 0)
  assert.equal(statuses.some(([, status]) => status === 'failed'), false)
})

test('the global concurrency cap queues extra sessions and starts them on release', async () => {
  const pending = new Map()
  const calls = []
  const { scheduler, statuses } = harness({
    summarize: async ({ sessionId }) => {
      calls.push(sessionId)
      const waiter = deferred()
      pending.set(sessionId, waiter)
      return waiter.promise
    },
  })
  scheduler.note('a', important)
  scheduler.note('b', important)
  scheduler.note('c', important)
  await flush()
  assert.deepEqual(calls, ['a', 'b'])
  assert.deepEqual(statuses.filter(([, status]) => status === 'queued').map(([id]) => id), ['a', 'b', 'c'])
  pending.get('a').resolve({ headline: 'a' })
  await flush()
  assert.deepEqual(calls, ['a', 'b', 'c'])
  pending.get('b').resolve({ headline: 'b' })
  pending.get('c').resolve({ headline: 'c' })
  await flush()
})

test('cancelling a queued session removes it without touching the running one', async () => {
  const pending = new Map()
  const calls = []
  const { scheduler } = harness({
    options: { maxConcurrent: 1 },
    summarize: async ({ sessionId }) => {
      calls.push(sessionId)
      const waiter = deferred()
      pending.set(sessionId, waiter)
      return waiter.promise
    },
  })
  scheduler.note('a', important)
  scheduler.note('b', important)
  scheduler.note('c', important)
  await flush()
  assert.deepEqual(calls, ['a'])
  scheduler.cancel('b')
  pending.get('a').resolve({ headline: 'a' })
  await flush()
  assert.deepEqual(calls, ['a', 'c'])
  pending.get('c').resolve({ headline: 'c' })
  await flush()
})

test('an exceeded request deadline aborts the call and marks the session failed', async () => {
  const { scheduler, clock, errors } = harness({
    options: { timeoutMs: 25 },
    summarize: async ({ sessionId }, signal) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('deadline'), { code: 'timeout' })), { once: true })
    }),
  })
  scheduler.note('a', important)
  await flush()
  clock.advance(25)
  await flush()
  assert.deepEqual(errors, [['a', 'timeout']])
  assert.equal(scheduler.statusOf('a'), 'failed')
})

test('requests for a queued session deduplicate and return the current status', async () => {
  const pending = deferred()
  const { scheduler, statuses } = harness({
    summarize: async () => pending.promise,
  })
  assert.equal(scheduler.request('a'), 'queued')
  assert.equal(scheduler.request('a'), 'queued')
  await flush()
  assert.equal(scheduler.request('a'), 'generating')
  assert.deepEqual(statuses, [['a', 'queued'], ['a', 'generating']])
  pending.resolve({ headline: 'a' })
  await flush()
})

test('cancelling an active request reports failed and prunes the session entry', async () => {
  const { scheduler, statuses } = harness({
    summarize: async ({ sessionId }, signal) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    }),
  })
  scheduler.note('a', important)
  await flush()
  assert.equal(scheduler.activeCount(), 1)
  scheduler.cancel('a')
  await flush()
  assert.deepEqual(statuses.at(-1), ['a', 'failed'])
  assert.equal(scheduler.statusOf('a'), 'idle')
  assert.equal(scheduler.activeCount(), 0)
})
