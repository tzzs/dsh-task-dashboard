import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createSummaryPersistence, defaultSummaryPath, migrateLegacyDataDir, resolveDshHome } from '../lib/persistence.js'
import { tempDir } from './helpers.mjs'

function summary(headline, generatedAt = 1_000) {
  return {
    headline, progress: 'progress', currentAction: 'action',
    risk: null, nextStep: null, confidence: 'high',
    generatedAt, basedOnEventSeq: 4,
  }
}

test('summaries survive a new persistence instance', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'task-dashboard', 'summaries.json')
    const first = createSummaryPersistence({ filePath, now: () => 5_000 })
    await first.record('session-a', summary('current'), summary('previous', 900))
    await first.flush()
    const second = createSummaryPersistence({ filePath, now: () => 5_000 })
    const records = await second.init()
    assert.equal(records.get('session-a').current.headline, 'current')
    assert.equal(records.get('session-a').previous.headline, 'previous')
    assert.equal(records.get('session-a').updatedAt, 5_000)
    const raw = JSON.parse(await readFile(filePath, 'utf8'))
    assert.equal(raw.version, 1)
    assert.equal(raw.summaries['session-a'].current.headline, 'current')
  } finally {
    await cleanup()
  }
})

test('a corrupt or missing file is an empty store, not a crash', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'summaries.json')
    const missing = createSummaryPersistence({ filePath, logger: { warn() {} } })
    assert.equal((await missing.init()).size, 0)

    await writeFile(filePath, 'not json', 'utf8')
    const corrupt = createSummaryPersistence({ filePath, logger: { warn() {} } })
    assert.equal((await corrupt.init()).size, 0)

    await writeFile(filePath, JSON.stringify({ version: 99, summaries: {} }), 'utf8')
    const wrongVersion = createSummaryPersistence({ filePath, logger: { warn() {} } })
    assert.equal((await wrongVersion.init()).size, 0)
  } finally {
    await cleanup()
  }
})

test('the store keeps only the newest records', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'summaries.json')
    let clock = 1_000
    const store = createSummaryPersistence({ filePath, now: () => clock, maxSessions: 2 })
    await store.record('old', summary('old', 1_000))
    clock = 2_000
    await store.record('middle', summary('middle', 2_000))
    clock = 3_000
    await store.record('new', summary('new', 3_000))
    await store.flush()
    const raw = JSON.parse(await readFile(filePath, 'utf8'))
    assert.deepEqual(Object.keys(raw.summaries).sort(), ['middle', 'new'])
  } finally {
    await cleanup()
  }
})

test('writes are atomic and leave no temporary file behind', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'nested', 'summaries.json')
    const store = createSummaryPersistence({ filePath, now: () => 1_000 })
    await store.record('session-a', summary('a'))
    await store.flush()
    const entries = await readdir(join(dir, 'nested'))
    assert.deepEqual(entries, ['summaries.json'])
  } finally {
    await cleanup()
  }
})

test('remove deletes one record and persists the change', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'summaries.json')
    const store = createSummaryPersistence({ filePath, now: () => 1_000 })
    await store.record('a', summary('a'))
    await store.record('b', summary('b'))
    await store.remove('a')
    await store.flush()
    const reopened = createSummaryPersistence({ filePath, now: () => 2_000 })
    const records = await reopened.init()
    assert.deepEqual([...records.keys()], ['b'])
  } finally {
    await cleanup()
  }
})

test('secret-bearing summary fields are redacted before persistence', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const filePath = join(dir, 'summaries.json')
    const store = createSummaryPersistence({ filePath, now: () => 1_000 })
    await store.record('a', summary('token=pw12345 leaked'), null)
    await store.flush()
    const raw = await readFile(filePath, 'utf8')
    assert.equal(raw.includes('pw12345'), false)
  } finally {
    await cleanup()
  }
})

test('the DSH home and default path follow the environment', () => {
  const configured = process.platform === 'win32' ? 'E:\\dsh-home' : '/tmp/dsh-home'
  assert.equal(resolveDshHome({ DSH_HOME: configured }), resolve(configured))
  const path = defaultSummaryPath({ DSH_HOME: configured })
  assert.match(path, /task-dashboard[\\/]summaries\.json$/)
})

test('a pre-rename task-board directory is carried over once', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    const legacy = join(dir, 'task-board')
    await mkdir(legacy, { recursive: true })
    await writeFile(join(legacy, 'summaries.json'), '{"sessions":{}}\n', 'utf8')

    assert.equal(await migrateLegacyDataDir({ DSH_HOME: dir }), true)
    const carried = await readFile(join(dir, 'task-dashboard', 'summaries.json'), 'utf8')
    assert.equal(carried, '{"sessions":{}}\n', 'the summaries move with the directory')
    await assert.rejects(() => readdir(legacy), 'the legacy directory is gone')

    // A second boot must not undo or repeat the move.
    assert.equal(await migrateLegacyDataDir({ DSH_HOME: dir }), false)
  } finally {
    await cleanup()
  }
})

test('an existing task-dashboard directory is never overwritten', async () => {
  const { dir, cleanup } = await tempDir()
  try {
    await mkdir(join(dir, 'task-board'), { recursive: true })
    await writeFile(join(dir, 'task-board', 'summaries.json'), '{"sessions":{"old":1}}\n', 'utf8')
    await mkdir(join(dir, 'task-dashboard'), { recursive: true })
    await writeFile(join(dir, 'task-dashboard', 'summaries.json'), '{"sessions":{"new":1}}\n', 'utf8')

    assert.equal(await migrateLegacyDataDir({ DSH_HOME: dir }), false)
    const kept = await readFile(join(dir, 'task-dashboard', 'summaries.json'), 'utf8')
    assert.equal(kept, '{"sessions":{"new":1}}\n', 'the live directory wins')
  } finally {
    await cleanup()
  }
})
