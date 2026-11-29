import assert from 'node:assert/strict'
import test from 'node:test'
import {
  filterIssues, filterPrs, matchesIssueQuery, matchesPrQuery, parseWatchQuery, tokenize,
} from '../lib/watch/query.js'

function issue(overrides = {}) {
  return {
    id: 'tzzs/demo#2', repoId: 'tzzs/demo', number: 2, title: 'Add PR comment export',
    state: 'open', author: 'tzzs', labels: ['enhancement', 'ui'], assignees: ['tzzs'],
    ...overrides,
  }
}

function pr(overrides = {}) {
  return {
    id: 'tzzs/demo#12', repoId: 'tzzs/demo', number: 12, title: 'Draw status icons',
    state: 'open', isDraft: false, author: 'tzzs', labels: ['client'], assignees: [],
    reviewers: [{ login: 'reviewer-a', state: 'approved' }, { login: 'reviewer-b', state: 'pending' }],
    ...overrides,
  }
}

test('the tokenizer keeps quoted qualifier values together', () => {
  assert.deepEqual(tokenize('is:issue label:"good first issue"  author:tzzs'), [
    'is:issue', 'label:good first issue', 'author:tzzs',
  ])
  assert.deepEqual(tokenize('  '), [])
  assert.deepEqual(tokenize('label:\'two words\''), ['label:two words'])
})

test('the query grammar reads entity, state, draft, people, labels, and text', () => {
  const parsed = parseWatchQuery('is:issue is:open author:tzzs label:"good first issue" assignee:@me crash', { viewer: 'TZZS' })
  assert.equal(parsed.type, 'issue')
  assert.equal(parsed.state, 'open')
  assert.deepEqual(parsed.author, ['tzzs'])
  assert.deepEqual(parsed.label, ['good first issue'])
  assert.deepEqual(parsed.assignee, ['tzzs'])
  assert.deepEqual(parsed.text, ['crash'])
  assert.equal(parseWatchQuery('is:pr is:merged').type, 'pr')
  assert.equal(parseWatchQuery('is:pr is:merged').state, 'merged')
  assert.equal(parseWatchQuery('is:draft').type, 'pr')
  assert.equal(parseWatchQuery('review:@me', { viewer: 'ann' }).review[0], 'ann')
  assert.equal(parseWatchQuery('is:banana').text[0], 'is:banana')
})

test('issue queries match the visible row fields', () => {
  const parsed = parseWatchQuery('is:issue is:open enhancement tzzs #2')
  assert.equal(matchesIssueQuery(issue(), parsed), true)
  assert.equal(matchesIssueQuery(issue({ state: 'closed' }), parsed), false)
  assert.equal(matchesIssueQuery(issue({ author: 'other' }), parseWatchQuery('author:tzzs')), false)
  assert.equal(matchesIssueQuery(issue(), parseWatchQuery('author:tzzs')), true)
  assert.equal(matchesIssueQuery(issue(), parseWatchQuery('label:missing')), false)
  assert.equal(matchesIssueQuery(issue(), parseWatchQuery('assignee:tzzs')), true)
  assert.equal(matchesIssueQuery(issue(), parseWatchQuery('is:pr')), false)
  assert.equal(matchesIssueQuery(issue(), parseWatchQuery('review:reviewer-a')), false)
})

test('PR queries include draft, checks-independent state, reviewers, and labels', () => {
  assert.equal(matchesPrQuery(pr(), parseWatchQuery('is:pr is:open')), true)
  assert.equal(matchesPrQuery(pr({ state: 'merged' }), parseWatchQuery('is:open')), false)
  assert.equal(matchesPrQuery(pr({ state: 'merged' }), parseWatchQuery('is:merged')), true)
  assert.equal(matchesPrQuery(pr({ isDraft: true }), parseWatchQuery('is:draft')), true)
  assert.equal(matchesPrQuery(pr(), parseWatchQuery('is:draft')), false)
  assert.equal(matchesPrQuery(pr(), parseWatchQuery('review:reviewer-a')), true)
  assert.equal(matchesPrQuery(pr(), parseWatchQuery('review:reviewer-c')), false)
  assert.equal(matchesPrQuery(pr(), parseWatchQuery('label:client')), true)
  assert.equal(matchesPrQuery(pr(), parseWatchQuery('is:issue')), false)
})

test('structured issue filters AND with the query and apply the assigned preset', () => {
  const list = [
    issue({ number: 1, assignees: ['tzzs'] }),
    issue({ number: 2, assignees: [] }),
    issue({ number: 3, state: 'closed' }),
  ]
  const open = filterIssues(list, { viewer: 'tzzs' })
  assert.deepEqual(open.map((item) => item.number), [1, 2])
  const assigned = filterIssues(list, {
    viewer: 'tzzs',
    filters: { state: 'any', preset: 'assigned' },
  })
  assert.deepEqual(assigned.map((item) => item.number), [1])
  const closed = filterIssues(list, { filters: { state: 'closed' } })
  assert.deepEqual(closed.map((item) => item.number), [3])
  const any = filterIssues(list, { filters: { state: 'any' }, query: 'is:open' })
  assert.deepEqual(any.map((item) => item.number), [1, 2])
  const byAuthor = filterIssues(list, { filters: { state: 'any', author: 'tzz' } })
  assert.deepEqual(byAuthor.map((item) => item.number), [1, 2, 3])
  assert.deepEqual(filterIssues(list, { filters: { state: 'any', label: 'ui' } }).length, 3)
  assert.deepEqual(filterIssues(list, { filters: { state: 'any', assignee: 'tzzs' } }).map((item) => item.number), [1, 3])
  assert.deepEqual(filterIssues(list, { viewer: 'nobody', filters: { state: 'any', preset: 'assigned' } }), [])
})

test('structured PR filters cover status, draft, view, and people fields', () => {
  const list = [
    pr({ number: 1 }),
    pr({ number: 2, isDraft: true }),
    pr({ number: 3, state: 'merged' }),
    pr({ number: 4, state: 'closed' }),
  ]
  assert.deepEqual(filterPrs(list).map((item) => item.number), [1, 2])
  assert.deepEqual(filterPrs(list, { filters: { status: 'merged' } }).map((item) => item.number), [3])
  assert.deepEqual(filterPrs(list, { filters: { status: 'all', draftOnly: true } }).map((item) => item.number), [2])
  assert.deepEqual(filterPrs(list, { viewer: 'tzzs', filters: { status: 'all', show: 'authored' } }).map((item) => item.number), [1, 2, 3, 4])
  assert.deepEqual(filterPrs(list, { viewer: 'reviewer-b', filters: { status: 'all', show: 'review' } }).map((item) => item.number), [1, 2, 3, 4])
  assert.deepEqual(filterPrs(list, { viewer: 'nobody', filters: { status: 'all', show: 'review' } }), [])
  assert.deepEqual(filterPrs(list, { filters: { status: 'all', review: 'reviewer-a' } }).length, 4)
  assert.deepEqual(filterPrs(list, { filters: { status: 'all', review: 'missing' } }), [])
  assert.deepEqual(filterPrs(list, { filters: { status: 'all', author: 'tzzs', label: 'client' } }).length, 4)
  assert.deepEqual(filterPrs(list, { filters: { status: 'all', assignee: 'tzzs' } }), [])
  assert.deepEqual(filterPrs(list, { filters: { status: 'all' }, query: 'is:merged' }).map((item) => item.number), [3])
})
