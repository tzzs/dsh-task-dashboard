import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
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
  assert.match(path, /task-dashboard[\\/]watch\.json$/)
  assert.match(path, /dsh-home/i)
})

test('repositories persist across store instances with normalization', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'task-dashboard', 'watch.json')
    const store = createWatchStore({ filePath, now: () => 10_000 })
    await store.init()
    const added = await store.addRepo({ repo: 'TZZS/Demo', path: 'E:\\workspaces\\demo', autoClaim: true })
    assert.equal(added.ok, true)
    assert.equal(added.repo.id, 'tzzs/demo')
    assert.equal(added.repo.owner, 'TZZS')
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
    await store.addRepo({ repo: 'a/b' })
    assert.deepEqual(await store.addRepo({ repo: 'A/B' }), { ok: false, error: 'already-watched' })
    for (let index = 0; index < 19; index += 1) {
      await store.addRepo({ repo: `owner${index}/repo` })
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
    await store.addRepo({ repo: 'a/b' })
    const updated = await store.updateRepo('a/b', { autoClaim: true, path: 'E:\\x' })
    assert.equal(updated.ok, true)
    assert.equal(store.repos()[0].autoClaim, true)
    assert.equal(store.repos()[0].path, 'E:\\x')
    assert.deepEqual(await store.updateRepo('missing/repo', { autoClaim: true }), { ok: false, error: 'not-found' })
    await store.recordClaim(claim())
    const removed = await store.removeRepo('a/b')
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
    await store.addRepo({ repo: 'a/b' })
    const marked = await store.markSeen('a/b', [3, 1, 2, 2])
    assert.deepEqual(store.repos()[0].seenIssues, [1, 2, 3])
    assert.equal(store.repos()[0].seenInitialized, true)
    const many = Array.from({ length: 505 }, (_value, index) => index + 1)
    const capped = await store.markSeen('a/b', many)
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
    await store.addRepo({ repo: 'tzzs/demo' })
    assert.deepEqual(await store.recordClaim(claim({ sessionId: '../bad' })), { ok: false, error: 'invalid-claim' })
    assert.deepEqual(await store.recordClaim(claim({ number: 0 })), { ok: false, error: 'invalid-claim' })
    await store.recordClaim(claim({ sessionId: 'session-one', at: 1_000 }))
    await store.recordClaim(claim({ sessionId: 'session-two', at: 2_000, trigger: 'manual' }))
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

test('a write that lands before init cannot wipe the existing repository list', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'watch.json')
    const first = createWatchStore({ filePath })
    await first.init()
    await first.addRepo({ repo: 'a/b' })
    await first.flush()

    const second = createWatchStore({ filePath })
    const added = await second.addRepo({ repo: 'c/d' })
    assert.equal(added.ok, true)

    const reloaded = createWatchStore({ filePath })
    const document = await reloaded.init()
    assert.deepEqual(document.repos.map((repo) => repo.id).sort(), ['a/b', 'c/d'])
  } finally {
    await cleanup()
  }
})

test('a repository keeps the display casing while its identity stays lowercase', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const store = createWatchStore({ filePath: join(dir, 'watch.json') })
    await store.init()
    const added = await store.addRepo({ repo: 'Tzzs/ModUI' })
    assert.equal(added.ok, true)
    assert.equal(added.repo.id, 'tzzs/modui')
    assert.equal(added.repo.owner, 'Tzzs')
    assert.equal(added.repo.name, 'ModUI')
  } finally {
    await cleanup()
  }
})

test('the store refuses to touch the real DSH home under the test runner', async () => {
  assert.throws(
    () => createWatchStore({ env: { NODE_TEST_CONTEXT: 'child-v8' } }),
    /tests must pass filePath or set an isolated DSH_HOME/,
  )
  const { dir, cleanup } = await tempDir()
  try {
    const store = createWatchStore({ env: { NODE_TEST_CONTEXT: 'child-v8', DSH_HOME: dir } })
    assert.equal(store.filePath.includes(dir), true)
  } finally {
    await cleanup()
  }
})

test('a temp store leaves the DSH_HOME watch file byte-identical', async () => {
  const home = await tempDir()
  const work = await tempDir()
  try {
    const realPath = join(home.dir, 'task-dashboard', 'watch.json')
    await mkdir(dirname(realPath), { recursive: true })
    await writeFile(realPath, '{"version":1,"repos":[],"claims":[]}', 'utf8')
    const before = await readFile(realPath, 'utf8')

    const store = createWatchStore({ filePath: join(work.dir, 'watch.json') })
    await store.init()
    await store.addRepo({ repo: 'tzzs/demo' })
    await store.recordClaim(claim())
    await store.flush()

    assert.equal(await readFile(realPath, 'utf8'), before)
  } finally {
    await home.cleanup()
    await work.cleanup()
  }
})

test('project-root settings persist, clear to the default, and survive reload', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'watch.json')
    const store = createWatchStore({ filePath })
    await store.init()
    assert.deepEqual(store.settings(), { projectRoot: null })
    await store.updateSettings({ projectRoot: 'E:\projects' })
    assert.deepEqual(store.settings(), { projectRoot: 'E:\projects' })
    const reloaded = createWatchStore({ filePath })
    await reloaded.init()
    assert.deepEqual(reloaded.settings(), { projectRoot: 'E:\projects' })
    await reloaded.updateSettings({ projectRoot: null })
    assert.deepEqual(reloaded.settings(), { projectRoot: null })
  } finally {
    await cleanup()
  }
})

test('a watermark write from another host preserves the project root', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'watch.json')
    const first = createWatchStore({ filePath, now: () => 1_000 })
    const second = createWatchStore({ filePath, now: () => 1_000 })
    await first.init()
    await first.addRepo({ repo: 'tzzs/demo' })
    await second.init()
    await first.updateSettings({ projectRoot: 'E:\projects' })
    const marked = await second.markSeen('tzzs/demo', [3, 1])
    assert.equal(marked.ok, true)
    const reloaded = createWatchStore({ filePath })
    await reloaded.init()
    assert.deepEqual(reloaded.settings(), { projectRoot: 'E:\projects' })
    assert.deepEqual(reloaded.repos()[0].seenIssues, [1, 3])
    assert.equal(reloaded.repos()[0].seenInitialized, true)
  } finally {
    await cleanup()
  }
})

test('two hosts that add different repositories keep both', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'watch.json')
    const first = createWatchStore({ filePath })
    const second = createWatchStore({ filePath })
    await first.init()
    await second.init()
    assert.equal((await first.addRepo({ repo: 'tzzs/one' })).ok, true)
    assert.equal((await second.addRepo({ repo: 'tzzs/two' })).ok, true)
    const reloaded = createWatchStore({ filePath })
    await reloaded.init()
    assert.deepEqual(reloaded.repos().map((repo) => repo.id), ['tzzs/one', 'tzzs/two'])
  } finally {
    await cleanup()
  }
})

test('a rejected write leaves the in-memory setting unchanged', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const blocker = join(dir, 'blocker')
    await writeFile(blocker, 'not a directory')
    const store = createWatchStore({ filePath: join(blocker, 'watch.json') })
    await assert.rejects(store.updateSettings({ projectRoot: 'E:\projects' }))
    assert.deepEqual(store.settings(), { projectRoot: null })
    await assert.rejects(store.addRepo({ repo: 'tzzs/demo' }))
    assert.deepEqual(store.repos(), [])
  } finally {
    await cleanup()
  }
})
