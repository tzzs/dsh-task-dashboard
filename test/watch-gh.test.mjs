import assert from 'node:assert/strict'
import test from 'node:test'
import { createGhRunner, GhError, ISSUE_FIELDS, PR_FIELDS } from '../lib/watch/gh.js'

function fakeExec(responses = {}) {
  const calls = []
  const exec = (file, args, options, callback) => {
    calls.push({ file, args, options })
    const key = args[0]
    const value = responses[key]
    if (value === undefined) {
      queueMicrotask(() => callback(new Error(`no response for ${key}`), '', ''))
      return
    }
    if (value instanceof Error) {
      queueMicrotask(() => callback(value, '', ''))
      return
    }
    queueMicrotask(() => callback(null, value, ''))
  }
  return { exec, calls }
}

test('the runner keeps gh arguments intact and never uses a shell', async () => {
  const { exec, calls } = fakeExec({
    issue: '[]',
    pr: '[]',
  })
  const runner = createGhRunner({ exec, minIntervalMs: 0 })
  await runner.listIssues({ owner: 'tzzs', name: 'demo' })
  await runner.listPullRequests({ owner: 'tzzs', name: 'demo' })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].file, 'gh')
  assert.deepEqual(calls[0].args.slice(0, 2), ['issue', 'list'])
  assert.ok(calls[0].args.includes('--repo'))
  assert.ok(calls[0].args.includes('tzzs/demo'))
  assert.ok(calls[0].args.includes(ISSUE_FIELDS))
  assert.ok(calls[1].args.includes(PR_FIELDS))
  assert.equal(calls[0].options.shell, undefined)
  assert.equal(calls[0].options.windowsHide, true)
})

test('one repository loads issues before pull requests so gh never bursts', async () => {
  const order = []
  const { exec } = fakeExec({ issue: '[]', pr: '[]' })
  const runner = createGhRunner({
    exec: (file, args, options, callback) => {
      order.push(args[0])
      queueMicrotask(() => callback(null, '[]', ''))
    },
    minIntervalMs: 0,
  })
  await runner.fetchRepo({ owner: 'tzzs', name: 'demo' })
  assert.deepEqual(order, ['issue', 'pr'])
})

test('concurrent calls are serialized with the configured spacing', async () => {
  let clock = 1000
  const waits = []
  const { exec } = fakeExec({ issue: '[]', pr: '[]' })
  const runner = createGhRunner({
    exec,
    minIntervalMs: 500,
    now: () => clock,
    wait: async (ms) => { waits.push(ms); clock += ms },
  })
  await Promise.all([
    runner.listIssues({ owner: 'tzzs', name: 'demo' }),
    runner.listPullRequests({ owner: 'tzzs', name: 'demo' }),
  ])
  assert.equal(waits.length >= 1, true)
  assert.ok(waits.every((ms) => ms > 0 && ms <= 500))
})

test('a gh failure becomes one stable error code', async () => {
  const { exec } = fakeExec({ issue: new Error('boom') })
  const runner = createGhRunner({ exec, minIntervalMs: 0 })
  await assert.rejects(
    () => runner.listIssues({ owner: 'tzzs', name: 'demo' }),
    (error) => error instanceof GhError && error.code === 'gh-failed',
  )
})

test('the quota probe reads the remaining GraphQL points and the reset time', async () => {
  const { exec, calls } = fakeExec({ api: '4821 1795961136' })
  const runner = createGhRunner({ exec, minIntervalMs: 0 })
  const quota = await runner.quota()
  assert.deepEqual(quota, { remaining: 4821, reset: 1795961136000 })
  assert.deepEqual(calls[0].args, ['api', 'rate_limit', '--jq', '.resources.graphql.remaining + " " + (.resources.graphql.reset|tostring)'])
})

test('a broken quota probe answers null instead of failing the refresh', async () => {
  const { exec } = fakeExec({ api: new Error('boom') })
  const runner = createGhRunner({ exec, minIntervalMs: 0 })
  assert.equal(await runner.quota(), null)
})

test('the raw gh stderr stays on the error for the Host log, redacted and bounded', async () => {
  const stderr = `GraphQL: API rate limit already exceeded token ghp_${'a'.repeat(30)} ${'x'.repeat(800)}`
  const { exec } = fakeExec({ issue: Object.assign(new Error('exit 1'), { stderr }) })
  const runner = createGhRunner({ exec, minIntervalMs: 0 })
  await assert.rejects(
    () => runner.listIssues({ owner: 'tzzs', name: 'demo' }),
    (error) => {
      assert.equal(error.code, 'rate-limited')
      assert.equal(error.detail.includes('ghp_'), false)
      assert.ok(Array.from(error.detail).length <= 500)
      return true
    },
  )
})
