import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyFailure, FAILURE_CATEGORIES } from '../lib/watch/failure.js'

test('every internal failure code maps to one UI category', () => {
  const cases = {
    'host-disconnected': 'host-disconnected',
    'path-missing': 'host-disconnected',
    'gh-not-found': 'gh-missing',
    'no-remote': 'no-remote',
    'remote-mismatch': 'no-remote',
    'gh-auth': 'gh-auth',
    'gh-missing': 'gh-missing',
    'repo-not-found': 'repo-not-found',
    'not-found': 'repo-not-found',
    'gh-permission': 'gh-permission',
    forbidden: 'gh-permission',
    timeout: 'timeout',
    'rate-limited': 'rate-limited',
    'gh-failed': 'unknown',
    mystery: 'unknown',
    '': 'unknown',
  }
  for (const [code, category] of Object.entries(cases)) {
    const result = classifyFailure(code)
    assert.equal(result.category, category, code)
    assert.equal(result.retryable, true, code)
  }
})

test('the category vocabulary is the nine UI reasons, in a stable order', () => {
  assert.deepEqual(Array.from(FAILURE_CATEGORIES), [
    'host-disconnected', 'no-remote', 'repo-not-found', 'gh-permission',
    'gh-auth', 'gh-missing', 'timeout', 'rate-limited', 'unknown',
  ])
})
