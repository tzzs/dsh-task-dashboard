import assert from 'node:assert/strict'
import test from 'node:test'
import { LIMITS } from '../lib/constants.js'
import { applyEvent, buildSnapshot, createSessionFacts } from '../lib/reducer.js'
import { SummaryError } from '../lib/summary/parse.js'
import { createSummaryService, resolveRouteCandidates } from '../lib/summary/service.js'
import { eventFactory, fakeLlm, header, userMessage } from './helpers.mjs'

const TEXT = '{"headline":"Building the board","progress":"Reducer is done.","currentAction":"Writing tests.","risk":null,"nextStep":"Open the PR.","confidence":"high"}'

function sessionFixture(extra = {}) {
  const event = eventFactory()
  let facts = createSessionFacts(header())
  facts = applyEvent(facts, event('user/message', userMessage('Build a task board for every session.')))
  facts = applyEvent(facts, event('turn/start', { turn: 1 }))
  facts = { ...facts, modelRoute: { provider: 'fake', model: 'fake-model' }, ...extra }
  const snapshot = buildSnapshot(facts, { current: null, previous: null, status: 'idle' }, { now: 5_000 })
  return { facts, snapshot }
}

function logger() {
  const messages = []
  return { messages, warn: (message) => messages.push(String(message)) }
}

test('a prepared call receives a bounded prompt, output budget, and low-effort controls', async () => {
  const { facts, snapshot } = sessionFixture()
  const fake = fakeLlm({ text: TEXT })
  let streamOptions
  fake.context.llm.prepareCall = (async (config, signal, configure) => {
    const controls = configure(
      { maxTokens: config.maxTokens },
      { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } },
    )
    fake.calls.push({ config: { ...config, ...controls }, signal })
    return {
      config: { ...config, ...controls },
      stream: async function* (options) {
        streamOptions = options
        yield { type: 'text-delta', index: 0, text: TEXT }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
  })
  const service = createSummaryService({ ctx: fake.context, now: () => 9_999, logger: logger() })
  const summary = await service({ sessionId: 'session-alpha', snapshot, facts })
  assert.equal(summary.headline, 'Building the board')
  assert.equal(summary.generatedAt, 9_999)
  assert.equal(summary.basedOnEventSeq, snapshot.freshness.lastEventSeq)
  assert.equal(fake.calls[0].config.provider, 'fake')
  assert.equal(fake.calls[0].config.model, 'fake-model')
  assert.equal(fake.calls[0].config.maxTokens, LIMITS.summaryMaxOutputTokens)
  assert.equal(fake.calls[0].config.reasoningEffort, 'low')
  assert.equal(streamOptions.reasoningEffort, 'low')
  assert.equal(streamOptions.purpose, 'task-dashboard-summary')
  assert.equal(streamOptions.sessionId, 'session-alpha')
  assert.ok(streamOptions.system.includes('Use only the facts'))
  const prompt = streamOptions.messages[0].content[0].text
  assert.ok(prompt.includes('Build a task board for every session.'))
  assert.ok(prompt.includes('<facts>'))
})

test('a route without reasoning metadata receives no reasoning override', async () => {
  const { facts, snapshot } = sessionFixture()
  const fake = fakeLlm({ text: TEXT })
  let configured
  fake.context.llm.prepareCall = async (config, _signal, configure) => {
    configured = configure({ maxTokens: config.maxTokens }, {})
    return {
      config: { ...config, ...configured },
      stream: async function* () {
        yield { type: 'text-delta', index: 0, text: TEXT }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
  }
  await createSummaryService({ ctx: fake.context, logger: logger() })({ sessionId: 'session-alpha', snapshot, facts })
  assert.equal(configured.reasoningEffort, undefined)
})

test('route selection prefers the session route, then the default, then live routes', () => {
  const fake = fakeLlm()
  const live = { requestHeader: () => ({ config: { provider: 'live', model: 'live-model' } }) }
  const ctx = {
    get: (key) => key === 'agentDefaultModel' ? { currentSelection: () => ({ provider: 'default', model: 'default-model' }) } : undefined,
    sessions: { list: () => [live] },
  }
  const facts = { modelRoute: { provider: 'session', model: 'session-model' } }
  assert.deepEqual(resolveRouteCandidates(ctx, facts).map((route) => route.provider), ['session', 'default', 'live'])
  assert.deepEqual(resolveRouteCandidates({ get: () => undefined, sessions: { list: () => [] } }, null), [])
})

test('a broken session route falls back to the default route', async () => {
  const { facts, snapshot } = sessionFixture({ modelRoute: { provider: 'bad', model: 'bad-model' } })
  const fake = fakeLlm({ text: TEXT })
  fake.context.get = (key) => key === 'agentDefaultModel'
    ? { currentSelection: () => ({ provider: 'good', model: 'good-model' }) }
    : undefined
  fake.context.llm.prepareCall = async (config, signal) => {
    fake.calls.push({ config, signal })
    if (config.provider === 'bad') throw new Error('no adapter')
    return {
      config: { ...config, maxTokens: config.maxTokens },
      stream: async function* () {
        yield { type: 'text-delta', index: 0, text: TEXT }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }
  }
  const summary = await createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })({ sessionId: 'session-alpha', snapshot, facts })
  assert.equal(summary.headline, 'Building the board')
  assert.deepEqual(fake.calls.map((call) => call.config.provider), ['bad', 'good'])
})

test('strict parsing failures surface as summary errors', async () => {
  for (const [text, code] of [
    ['not json', 'invalid_json'],
    ['{"headline":"only"', 'invalid_json'],
    [JSON.stringify({ headline: 'x', progress: 'y' }), 'invalid_shape'],
  ]) {
    const { facts, snapshot } = sessionFixture()
    const fake = fakeLlm({ text })
    const service = createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })
    await assert.rejects(
      service({ sessionId: 'session-alpha', snapshot, facts }),
      (error) => error instanceof SummaryError && error.code === code,
    )
  }
})

test('missing output lowers confidence instead of failing the card', async () => {
  const { facts, snapshot } = sessionFixture()
  const fake = fakeLlm({ text: JSON.stringify({ headline: 'H', progress: 'P', currentAction: 'C' }) })
  const summary = await createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })({ sessionId: 'session-alpha', snapshot, facts })
  assert.equal(summary.confidence, 'low')
  assert.equal(summary.risk, null)
  assert.equal(summary.nextStep, null)
})

test('a model timeout aborts the request and reports a timeout code', async () => {
  const { facts, snapshot } = sessionFixture()
  const fake = fakeLlm({ waitForAbort: true })
  const service = createSummaryService({
    ctx: fake.context,
    now: () => 1,
    logger: logger(),
    limits: { ...LIMITS, summaryTimeoutMs: 25 },
  })
  await assert.rejects(
    service({ sessionId: 'session-alpha', snapshot, facts }),
    (error) => error instanceof SummaryError && error.code === 'timeout',
  )
})

test('caller cancellation reports aborted and stops the stream', async () => {
  const { facts, snapshot } = sessionFixture()
  const fake = fakeLlm({ waitForAbort: true })
  const controller = new AbortController()
  const service = createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })
  const running = service({ sessionId: 'session-alpha', snapshot, facts }, controller.signal)
  setImmediate(() => controller.abort())
  await assert.rejects(running, (error) => error instanceof SummaryError && error.code === 'aborted')
})

test('provider errors, aborted finishes, and incomplete streams are not presented as summaries', async () => {
  const cases = [
    [{ chunks: [{ type: 'finish', reason: { kind: 'error', failure: { message: 'bad', code: 'X' } } }] }, 'provider_error'],
    [{ chunks: [{ type: 'finish', reason: { kind: 'aborted', failure: { message: 'gone', code: 'X' } } }] }, 'aborted'],
    [{ chunks: [] }, 'stream_incomplete'],
  ]
  for (const [options, code] of cases) {
    const { facts, snapshot } = sessionFixture()
    const fake = fakeLlm(options)
    await assert.rejects(
      createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })({ sessionId: 'session-alpha', snapshot, facts }),
      (error) => error instanceof SummaryError && error.code === code,
    )
  }
})

test('no route is a distinct failure rather than an invented summary', async () => {
  const { facts, snapshot } = sessionFixture({ modelRoute: null })
  const fake = fakeLlm()
  await assert.rejects(
    createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })({ sessionId: 'session-alpha', snapshot, facts }),
    (error) => error instanceof SummaryError && error.code === 'route_missing',
  )
})

test('secrets stay out of the prompt and out of the stored summary', async () => {
  const event = eventFactory()
  let base = createSessionFacts(header())
  base = applyEvent(base, event('user/message', userMessage('Use token=pw12345 to call the API.')))
  base = applyEvent(base, event('turn/start', { turn: 1 }))
  base = { ...base, modelRoute: { provider: 'fake', model: 'fake-model' } }
  const snapshot = buildSnapshot(base, { current: null, previous: null, status: 'idle' }, { now: 2_000 })
  let streamOptions
  const fake = fakeLlm()
  fake.context.llm.prepareCall = async (config) => ({
    config: { ...config, maxTokens: config.maxTokens },
    stream: async function* (options) {
      streamOptions = options
      yield { type: 'text-delta', index: 0, text: JSON.stringify({ headline: 'token=pw12345 leaked?', progress: 'ok', currentAction: 'work' }) }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  })
  const logs = logger()
  const summary = await createSummaryService({ ctx: fake.context, now: () => 1, logger: logs })({ sessionId: 'session-alpha', snapshot, facts: base })
  const prompt = streamOptions.messages[0].content[0].text
  assert.equal(prompt.includes('pw12345'), false)
  assert.equal(summary.headline.includes('pw12345'), false)
  assert.equal(logs.messages.some((message) => message.includes('Build')), false)
})

test('a complete JSON object is accepted even when the model hits its output cap', async () => {
  const { facts, snapshot } = sessionFixture()
  const fake = fakeLlm({ text: TEXT, finish: { kind: 'max-tokens' } })
  const summary = await createSummaryService({ ctx: fake.context, now: () => 1, logger: logger() })({ sessionId: 'session-alpha', snapshot, facts })
  assert.equal(summary.headline, 'Building the board')
})
