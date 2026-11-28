import assert from 'node:assert/strict'
import test from 'node:test'
import { SummaryError, parseSummaryOutput, sanitizeSummary } from '../lib/summary/parse.js'

const valid = {
  headline: 'Implementing the task board',
  progress: 'Reducer and store are done; the client is next.',
  currentAction: 'Writing tests.',
  risk: null,
  nextStep: 'Run the suite and open a PR.',
  confidence: 'high',
}

test('a strict JSON object is accepted and bounded', () => {
  const value = parseSummaryOutput(JSON.stringify(valid))
  assert.deepEqual(value, valid)
  assert.equal(parseSummaryOutput(JSON.stringify({ ...valid, risk: undefined, nextStep: undefined, confidence: 'unknown' })).confidence, 'low')
  assert.equal(parseSummaryOutput(JSON.stringify({ ...valid, risk: '  ', nextStep: null })).risk, null)
})

test('markdown fences, prose, arrays, and empty output are rejected', () => {
  for (const text of [
    '```json\n' + JSON.stringify(valid) + '\n```',
    `Here is the summary: ${JSON.stringify(valid)}`,
    JSON.stringify([valid]),
    '',
    '   ',
  ]) {
    assert.throws(() => parseSummaryOutput(text), (error) => error instanceof SummaryError)
  }
})

test('missing required fields and wrong field types are rejected', () => {
  for (const value of [
    { ...valid, headline: undefined },
    { ...valid, progress: '' },
    { ...valid, currentAction: 12 },
    { ...valid, risk: 12 },
    { ...valid, nextStep: {} },
  ]) {
    assert.throws(() => parseSummaryOutput(JSON.stringify(value)), (error) => error.code === 'invalid_shape')
  }
})

test('missing or unknown confidence lowers to low instead of failing', () => {
  const { confidence: _confidence, ...withoutConfidence } = valid
  assert.equal(parseSummaryOutput(JSON.stringify(withoutConfidence)).confidence, 'low')
  assert.equal(parseSummaryOutput(JSON.stringify({ ...valid, confidence: 'certain' })).confidence, 'low')
})

test('secrets in model output are redacted before the summary leaves the service', () => {
  const value = parseSummaryOutput(JSON.stringify({
    ...valid,
    headline: 'Using token=pw12345',
    progress: 'Authorization: Bearer abcdefghijklmnop',
  }))
  assert.equal(value.headline.includes('pw12345'), false)
  assert.equal(value.progress.includes('abcdefghijklmnop'), false)
})

test('long model fields are truncated', () => {
  const value = parseSummaryOutput(JSON.stringify({
    ...valid,
    headline: 'h'.repeat(400),
    progress: 'p'.repeat(900),
    currentAction: 'c'.repeat(500),
  }))
  assert.ok(Array.from(value.headline).length <= 120)
  assert.ok(Array.from(value.progress).length <= 260)
  assert.ok(Array.from(value.currentAction).length <= 200)
})

test('invalid stored summaries are dropped and valid ones keep generation metadata', () => {
  assert.equal(sanitizeSummary(null), null)
  assert.equal(sanitizeSummary({ ...valid, headline: '' }), null)
  const stored = sanitizeSummary({ ...valid, generatedAt: 1234, basedOnEventSeq: 42 })
  assert.equal(stored.generatedAt, 1234)
  assert.equal(stored.basedOnEventSeq, 42)
  const missingMetadata = sanitizeSummary(valid)
  assert.equal(missingMetadata.generatedAt, 0)
  assert.equal(missingMetadata.basedOnEventSeq, 0)
})
