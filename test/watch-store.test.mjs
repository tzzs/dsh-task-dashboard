import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { createWatchStore, defaultWatchPath } from '../lib/watch/store.js'
import { tempDir } from './helpers.mjs'

function claim(overrides = {}) {
  return {
    repoId: 'tzzs/demo',
    kind: 'issue',
    number: 2,
    sessionId: 'session-abc',
    trigger: 'auto',
    mode: 'work',
    title: 'Fix the export',
    at: 5_000,
    ...overrides,
  }
}

test('the watch file sits beside the summary store and honors DSH_HOME', () => {
  const path = defaultWatchPath({ DSH_HOME: 'D:\\dsh-home' })
  assert.match(path, /task-board[\\/]watch\.json$/)
  assert.match(path, /dsh-home/i)
})

test('repositories persist across store instances with normalization', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'task-board', 'watch.json')
    const store = createWatchStore({ filePath, now: () => 10_000 })
    await store.init()
    const added = await store.addRepo({ repo: 'TZZS/Demo', path: 'E:\\workspaces\\demo', autoClaim: true })
    assert.equal(added.ok, true)
    await added.persist
    assert.equal(added.repo.id, 'tzzs/demo')
    assert.equal(added.repo.owner, 'tzzs')
    assert.equal(added.repo.autoClaim, true)
    assert.equal(added.repo.seenInitialized, false)
    assert.deepEqual(added.repo.seenIssues, [])

    const second = createWatchStore({ filePath })
    const loaded = await second.init()
    assert.equal(loaded.repos.length, 1)
    assert.equal(loaded.repos[0].id, 'tzzs/demo')
    assert.equal(loaded.repos[0].path, 'E:\\workspaces\\demo')
    assert.equal(loaded.repos[0].autoClaim, true)
  } finally {
    await cleanup()
  }
})

test('invalid, duplicate, and capped repositories are rejected', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const store = createWatchStore({ filePath: join(dir, 'watch.json') })
    await store.init()
    assert.deepEqual(await store.addRepo({ repo: 'not-a-repo' }), { ok: false, error: 'invalid-repo' })
    assert.deepEqual(await store.addRepo({ repo: '../escape/x' }), { ok: false, error: 'invalid-repo' })
    const first = await store.addRepo({ repo: 'a/b' })
    await first.persist
    assert.deepEqual(await store.addRepo({ repo: 'A/B' }), { ok: false, error: 'already-watched' })
    for (let index = 0; index < 19; index += 1) {
      const added = await store.addRepo({ repo: `owner${index}/repo` })
      await added.persist
    }
    assert.deepEqual(await store.addRepo({ repo: 'one/too-many' }), { ok: false, error: 'too-many-repos' })
  } finally {
    await cleanup()
  }
})

test('updates change the path and auto-claim switch; removal keeps the audit', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const store = createWatchStore({ filePath: join(dir, 'watch.json'), now: () => 1_000 })
    await store.init()
    const added = await store.addRepo({ repo: 'a/b' })
    await added.persist
    const updated = store.updateRepo('a/b', { autoClaim: true, path: 'E:\\x' })
    await updated.persist
    assert.equal(updated.ok, true)
    assert.equal(store.repos()[0].autoClaim, true)
    assert.equal(store.repos()[0].path, 'E:\\x')
    assert.deepEqual(store.updateRepo('missing/repo', { autoClaim: true }), { ok: false, error: 'not-found' })
    const recorded = store.recordClaim(claim())
    await recorded.persist
    const removed = store.removeRepo('a/b')
    await removed.persist
    assert.equal(removed.ok, true)
    assert.equal(store.repos().length, 0)
    assert.equal(store.claims().length, 1)
  } finally {
    await cleanup()
  }
})

test('markSeen merges, sorts, and keeps only the newest 500 issue numbers', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const store = createWatchStore({ filePath: join(dir, 'watch.json') })
    await store.init()
    const added = await store.addRepo({ repo: 'a/b' })
    await added.persist
    const marked = store.markSeen('a/b', [3, 1, 2, 2])
    await marked.persist
    assert.deepEqual(store.repos()[0].seenIssues, [1, 2, 3])
    assert.equal(store.repos()[0].seenInitialized, true)
    const many = Array.from({ length: 505 }, (_value, index) => index + 1)
    const capped = store.markSeen('a/b', many)
    await capped.persist
    assert.equal(store.repos()[0].seenIssues.length, 500)
    assert.equal(store.repos()[0].seenIssues[0], 6)
    assert.equal(store.repos()[0].seenIssues.at(-1), 505)
  } finally {
    await cleanup()
  }
})

test('claims validate targets, keep newest first, and answer per key and per session', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const store = createWatchStore({ filePath: join(dir, 'watch.json') })
    await store.init()
    const added = await store.addRepo({ repo: 'tzzs/demo' })
    await added.persist
    assert.deepEqual(store.recordClaim(claim({ sessionId: '../bad' })), { ok: false, error: 'invalid-claim' })
    assert.deepEqual(store.recordClaim(claim({ number: 0 })), { ok: false, error: 'invalid-claim' })
    const first = store.recordClaim(claim({ sessionId: 'session-one', at: 1_000 }))
    await first.persist
    const second = store.recordClaim(claim({ sessionId: 'session-two', at: 2_000, trigger: 'manual' }))
    await second.persist
    assert.deepEqual(store.claims().map((entry) => entry.sessionId), ['session-two', 'session-one'])
    assert.equal(store.latestClaim('tzzs/demo', 'issue', 2).sessionId, 'session-two')
    assert.equal(store.latestClaim('tzzs/demo', 'pr', 2), null)
    assert.equal(store.claimForSession('session-one').number, 2)
    assert.equal(store.claimForSession('missing'), null)
  } finally {
    await cleanup()
  }
})

test('a corrupt or foreign watch file reads as empty', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'watch.json')
    await writeFile(filePath, '{not json', 'utf8')
    const store = createWatchStore({ filePath, logger: { warn() {} } })
    const loaded = await store.init()
    assert.deepEqual(loaded, { repos: [], claims: [] })
    await writeFile(filePath, JSON.stringify({ version: 99, repos: [{}], claims: [{}] }), 'utf8')
    const foreign = createWatchStore({ filePath })
    assert.deepEqual(await foreign.init(), { repos: [], claims: [] })
  } finally {
    await cleanup()
  }
})
