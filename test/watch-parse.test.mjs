import assert from 'node:assert/strict'
import test from 'node:test'
import {
  classifyGhError, linkedIssueNumbers, normalizeIssue, normalizeIssues, normalizePr,
  parseGhJson, summarizeChecks, summarizeMerge, summarizeReviewers,
} from '../lib/watch/parse.js'

function issueRow(overrides = {}) {
  return {
    number: 2,
    title: 'Add PR comment export',
    state: 'OPEN',
    author: { login: 'tzzs' },
    labels: [{ name: 'enhancement' }, { name: 'ui' }],
    assignees: [{ login: 'tzzs' }],
    createdAt: '2026-08-18T07:09:48Z',
    updatedAt: '2026-08-19T07:09:48Z',
    url: 'https://github.com/tzzs/dsh-git-workspace/issues/2',
    ...overrides,
  }
}

function prRow(overrides = {}) {
  return {
    number: 12,
    title: 'Draw status icons',
    state: 'OPEN',
    isDraft: false,
    author: { login: 'tzzs' },
    labels: [],
    assignees: [],
    reviewRequests: [{ login: 'reviewer-a' }],
    reviews: [],
    statusCheckRollup: [
      { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'SUCCESS', name: 'test' },
      { __typename: 'StatusContext', state: 'SUCCESS', context: 'lint' },
    ],
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    closingIssuesReferences: [],
    body: '',
    createdAt: '2026-11-29T11:00:00Z',
    updatedAt: '2026-11-29T11:26:48Z',
    url: 'https://github.com/tzzs/dsh-task-dashboard/pull/12',
    ...overrides,
  }
}

test('issues normalize state, identity, labels, and time', () => {
  const issue = normalizeIssue('tzzs/dsh-git-workspace', issueRow())
  assert.equal(issue.id, 'tzzs/dsh-git-workspace#2')
  assert.equal(issue.number, 2)
  assert.equal(issue.state, 'open')
  assert.equal(issue.author, 'tzzs')
  assert.deepEqual(issue.labels, ['enhancement', 'ui'])
  assert.deepEqual(issue.assignees, ['tzzs'])
  assert.equal(issue.updatedAt, Date.parse('2026-08-19T07:09:48Z'))
  assert.equal(issue.url, 'https://github.com/tzzs/dsh-git-workspace/issues/2')
  assert.equal(normalizeIssue('r/x', issueRow({ state: 'CLOSED' })).state, 'closed')
  assert.equal(normalizeIssue('r/x', { number: 0, title: 'x' }), null)
  assert.equal(normalizeIssue('r/x', null), null)
})

test('issue text is redacted, truncated, and an empty title falls back to its number', () => {
  const issue = normalizeIssue('r/x', issueRow({
    title: `leak ghp_${'a'.repeat(30)} ${'x'.repeat(400)}`,
    url: 'javascript:alert(1)',
  }))
  assert.doesNotMatch(issue.title, /ghp_/)
  assert.ok(Array.from(issue.title).length <= 200)
  assert.equal(issue.url, '')
  assert.equal(normalizeIssue('r/x', issueRow({ title: '   ' })).title, '#2')
})

test('the issue list dedupes by number, sorts by update, and honors the cap', () => {
  const list = normalizeIssues('r/x', [
    issueRow({ number: 1, updatedAt: '2026-01-01T00:00:00Z' }),
    issueRow({ number: 2, updatedAt: '2026-03-01T00:00:00Z' }),
    issueRow({ number: 2, updatedAt: '2026-02-01T00:00:00Z' }),
    { nope: true },
  ])
  assert.deepEqual(list.map((item) => item.number), [2, 1])
  assert.equal(normalizeIssues('r/x', [issueRow(), issueRow({ number: 3 })], 1).length, 1)
})

test('check rollups reduce to one pass, pending, or failure summary', () => {
  assert.deepEqual(summarizeChecks([]), { status: 'none', total: 0, passing: 0, failing: 0, pending: 0, skipped: 0 })
  assert.equal(summarizeChecks([
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'SUCCESS' },
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'SKIPPED' },
    { __typename: 'StatusContext', state: 'SUCCESS' },
  ]).status, 'success')
  assert.equal(summarizeChecks([
    { __typename: 'CheckRun', status: 'IN_PROGRESS' },
  ]).status, 'pending')
  assert.equal(summarizeChecks([
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'TIMED_OUT' },
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'SUCCESS' },
  ]).status, 'failure')
  const summary = summarizeChecks([
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'SUCCESS' },
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'ACTION_REQUIRED' },
    { __typename: 'StatusContext', state: 'PENDING' },
    { __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'NEUTRAL' },
  ])
  assert.deepEqual(summary, { status: 'failure', total: 4, passing: 2, failing: 1, pending: 1, skipped: 1 })
})

test('reviewers merge latest review state with pending requests and exclude the author', () => {
  const reviewers = summarizeReviewers(prRow({
    reviewRequests: [{ login: 'pending-b' }, { login: 'reviewer-a' }],
    reviews: [
      { author: { login: 'reviewer-a' }, state: 'CHANGES_REQUESTED', submittedAt: '2026-11-01T00:00:00Z' },
      { author: { login: 'reviewer-a' }, state: 'APPROVED', submittedAt: '2026-11-02T00:00:00Z' },
      { author: { login: 'tzzs' }, state: 'APPROVED', submittedAt: '2026-11-02T00:00:00Z' },
    ],
  }))
  assert.deepEqual(reviewers, [
    { login: 'pending-b', state: 'pending' },
    { login: 'reviewer-a', state: 'approved' },
  ])
})

test('a newer changes-requested review wins even without a later timestamp', () => {
  const reviewers = summarizeReviewers(prRow({
    reviewRequests: [],
    reviews: [
      { author: { login: 'a' }, state: 'COMMENTED', submittedAt: '2026-11-02T00:00:00Z' },
      { author: { login: 'a' }, state: 'CHANGES_REQUESTED', submittedAt: '2026-11-01T00:00:00Z' },
    ],
  }))
  assert.deepEqual(reviewers, [{ login: 'a', state: 'changes_requested' }])
})

test('merge state maps conflicts, drafts, blocks, and readiness', () => {
  assert.equal(summarizeMerge(prRow()).state, 'ready')
  assert.equal(summarizeMerge(prRow({ mergeable: 'CONFLICTING' })).state, 'conflict')
  assert.equal(summarizeMerge(prRow({ mergeStateStatus: 'DIRTY' })).state, 'conflict')
  assert.equal(summarizeMerge(prRow({ isDraft: true })).state, 'draft')
  assert.equal(summarizeMerge(prRow({ mergeStateStatus: 'BEHIND' })).state, 'behind')
  assert.equal(summarizeMerge(prRow({ mergeStateStatus: 'BLOCKED' })).state, 'blocked')
  assert.equal(summarizeMerge(prRow({ mergeStateStatus: 'UNSTABLE' })).state, 'checks')
  assert.equal(summarizeMerge(prRow({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' })).state, 'unknown')
})

test('linked issues come from closing references, then from the body', () => {
  assert.deepEqual(linkedIssueNumbers(prRow({
    closingIssuesReferences: [{ number: 2 }, { number: 7 }, { number: 2 }],
  })), [2, 7])
  assert.deepEqual(linkedIssueNumbers(prRow({ body: 'Fixes #2\nResolves #8 and closes #2' })), [2, 8])
  assert.deepEqual(linkedIssueNumbers(prRow({ body: 'fixes thing' })), [])
})

test('PR state distinguishes merged, closed, and open', () => {
  assert.equal(normalizePr('r/x', prRow({ state: 'MERGED' })).state, 'merged')
  assert.equal(normalizePr('r/x', prRow({ state: 'CLOSED' })).state, 'closed')
  assert.equal(normalizePr('r/x', prRow({ state: 'OPEN' })).state, 'open')
  assert.equal(normalizePr('r/x', prRow({ state: 'OPEN', mergedAt: '2026-11-01T00:00:00Z' })).state, 'merged')
  const pr = normalizePr('r/x', prRow())
  assert.deepEqual(pr.linkedIssues, [])
  assert.equal(pr.reviewers.length, 1)
  assert.equal(pr.checks.status, 'success')
  assert.equal(pr.merge.state, 'ready')
})

test('gh errors map to stable codes without keeping stderr', () => {
  assert.equal(classifyGhError({ code: 'ENOENT' }), 'gh-not-found')
  assert.equal(classifyGhError({ stderr: 'To get started with GitHub CLI, please run: gh auth login' }), 'gh-auth')
  assert.equal(classifyGhError({ stderr: 'Could not resolve to a Repository' }), 'repo-not-found')
  assert.equal(classifyGhError({ stderr: 'HTTP 404: Not Found' }), 'repo-not-found')
  assert.equal(classifyGhError({ stderr: 'HTTP 403: Resource not accessible by integration' }), 'gh-permission')
  assert.equal(classifyGhError({ stderr: 'HTTP 403: Forbidden' }), 'gh-permission')
  assert.equal(classifyGhError({ stderr: 'HTTP 401: Bad credentials' }), 'gh-auth')
  assert.equal(classifyGhError({ killed: true }), 'timeout')
  assert.equal(classifyGhError({ stderr: 'API rate limit exceeded' }), 'rate-limited')
  assert.equal(classifyGhError({ stderr: 'GraphQL: API rate limit already exceeded' }), 'rate-limited')
  assert.equal(classifyGhError({ stderr: 'boom' }), 'gh-failed')
  assert.equal(classifyGhError(null), 'gh-failed')
})

test('gh JSON parsing accepts arrays and rejects other shapes', () => {
  assert.deepEqual(parseGhJson('[]'), [])
  assert.deepEqual(parseGhJson(''), [])
  assert.equal(parseGhJson('[{"number":1}]')[0].number, 1)
  assert.throws(() => parseGhJson('{"number":1}'))
  assert.throws(() => parseGhJson('not json'))
})
