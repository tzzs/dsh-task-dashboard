import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { createWatchService } from '../lib/watch/service.js'
import { createWatchStore } from '../lib/watch/store.js'
import { tempDir } from './helpers.mjs'

function issueRow(number, overrides = {}) {
  return {
    number,
    title: `Issue ${number}`,
    state: 'OPEN',
    author: { login: 'tzzs' },
    labels: [],
    assignees: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: `2026-01-0${Math.min(number, 9)}T00:00:00Z`,
    url: `https://github.com/tzzs/demo/issues/${number}`,
    ...overrides,
  }
}

function prRow(number, overrides = {}) {
  return {
    number,
    title: `PR ${number}`,
    state: 'OPEN',
    isDraft: false,
    author: { login: 'tzzs' },
    labels: [],
    assignees: [],
    reviewRequests: [],
    reviews: [],
    statusCheckRollup: [],
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    closingIssuesReferences: [],
    body: '',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    url: `https://github.com/tzzs/demo/pull/${number}`,
    ...overrides,
  }
}

function harness(options = {}) {
  const ghExtra = typeof options.quota === 'function' ? { quota: options.quota } : {}
  const data = new Map()
  const errors = new Map()
  const calls = []
  data.set('tzzs/demo', { issues: [issueRow(1), issueRow(2)], prs: [prRow(10)] })
  const gh = {
    ...ghExtra,
    async viewer() {
      return options.viewer ?? { ok: true, login: 'tzzs', error: null }
    },
    async fetchRepo(repo) {
      calls.push(repo.id)
      const error = errors.get(repo.id)
      if (error !== undefined) {
        const failure = new Error(error)
        failure.code = error
        throw failure
      }
      const value = data.get(repo.id) ?? { issues: [], prs: [] }
      return { issues: value.issues.slice(), prs: value.prs.slice() }
    },
  }
  const starts = []
  const claimer = {
    async start(input) {
      starts.push(input)
      if (options.claimError !== undefined) return { ok: false, error: options.claimError }
      return { ok: true, sessionId: `session-claim-${starts.length}` }
    },
  }
  const tasks = new Map()
  let clock = 1_000
  const now = () => clock
  return {
    gh, claimer, starts, calls, data, errors, tasks,
    advance: (ms) => { clock += ms },
    now,
    make: async (storeOptions = {}) => {
      const { dir, cleanup } = await tempDir()
      const store = createWatchStore({ filePath: join(dir, 'watch.json'), now })
      const service = createWatchService({
        store,
        gh,
        claimer,
        getTask: (sessionId) => tasks.get(sessionId),
        now,
        logger: { warn() {} },
        autoStart: false,
        platform: 'win32',
        ...storeOptions,
      })
      await service.init()
      return { service, store, cleanup }
    },
  }
}

async function addAndLoad(service, repo = 'tzzs/demo', extra = {}) {
  const added = await service.addRepo({ repo, path: 'E:\\workspaces\\demo', autoClaim: false, ...extra })
  assert.equal(added.ok, true)
  await service.refresh(added.repo.id)
  return added.repo
}

test('a repo loads issues and PRs into the snapshot with counts and a connected source', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    const snapshot = service.snapshot()
    assert.equal(snapshot.github.status, 'connected')
    assert.equal(snapshot.viewer.login, 'tzzs')
    assert.equal(snapshot.platform, 'win32')
    assert.equal(snapshot.repos.length, 1)
    const repo = snapshot.repos[0]
    assert.equal(repo.connection, 'connected')
    assert.equal(repo.issues.length, 2)
    assert.equal(repo.prs.length, 1)
    assert.deepEqual(repo.counts, { issues: 2, openIssues: 2, prs: 1, openPrs: 1 })
    assert.deepEqual(snapshot.failures, [])
    assert.equal(service.isInitialized(), true)
    assert.equal(service.linkForSession('missing'), null)
  } finally {
    await cleanup()
  }
})

test('one failed repo does not hide another, and retry fetches only the failed repo', async () => {
  const h = harness()
  h.data.set('tzzs/other', { issues: [issueRow(3)], prs: [] })
  h.errors.set('tzzs/other', 'rate-limited')
  const { service, cleanup } = await h.make()
  try {
    await service.addRepo({ repo: 'tzzs/demo', path: 'E:\\workspaces\\demo' })
    await service.addRepo({ repo: 'tzzs/other', path: 'E:\\workspaces\\other' })
    await service.refresh()
    let snapshot = service.snapshot()
    assert.equal(snapshot.repos.find((repo) => repo.id === 'tzzs/demo').connection, 'connected')
    const other = snapshot.repos.find((repo) => repo.id === 'tzzs/other')
    assert.equal(other.connection, 'error')
    assert.equal(other.error, 'rate-limited')
    assert.deepEqual(snapshot.failures, [{
      repoId: 'tzzs/other', repoName: 'other', error: 'rate-limited',
      category: 'rate-limited', retryable: true, detail: 'rate-limited',
    }])
    const before = h.calls.filter((id) => id === 'tzzs/demo').length
    h.errors.delete('tzzs/other')
    await service.refresh('tzzs/other')
    assert.equal(h.calls.filter((id) => id === 'tzzs/demo').length, before)
    snapshot = service.snapshot()
    assert.equal(snapshot.repos.find((repo) => repo.id === 'tzzs/other').connection, 'connected')
    assert.equal(snapshot.repos.find((repo) => repo.id === 'tzzs/other').issues.length, 1)
    assert.deepEqual(snapshot.failures, [])
  } finally {
    await cleanup()
  }
})

test('a repository that fails after a good load keeps its last good rows', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    assert.equal(service.snapshot().repos[0].issues.length, 2)
    h.errors.set('tzzs/demo', 'network-timeout')
    await service.refresh('tzzs/demo')
    const repo = service.snapshot().repos[0]
    assert.equal(repo.connection, 'error')
    assert.equal(repo.error, 'network-timeout')
    assert.equal(repo.issues.length, 2, 'rows from the last good load survive a later failure')
    assert.equal(repo.prs.length, 1)
  } finally {
    await cleanup()
  }
})

test('gh unavailability marks the source but still isolates a repo failure', async () => {
  const h = harness({ viewer: { ok: false, login: '', error: 'gh-auth' } })
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    const snapshot = service.snapshot()
    assert.deepEqual(snapshot.github, { status: 'error', error: 'gh-auth' })
    assert.equal(snapshot.repos[0].connection, 'connected')
  } finally {
    await cleanup()
  }
})

test('the cache serves repeats and force refresh bypasses it', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    const repo = await addAndLoad(service)
    const calls = h.calls.length
    await service.refresh(repo.id, { force: false })
    assert.equal(h.calls.length, calls)
    h.advance(60_000)
    await service.refresh(repo.id, { force: false })
    assert.equal(h.calls.length, calls + 1)
    await service.refresh(repo.id, { force: true })
    assert.equal(h.calls.length, calls + 2)
  } finally {
    await cleanup()
  }
})

test('the first successful load baselines issues and claims none, even with auto-claim on', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service, 'tzzs/demo', { autoClaim: true })
    assert.equal(h.starts.length, 0)
    h.data.get('tzzs/demo').issues.push(issueRow(3))
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1)
    assert.equal(h.starts[0].number, 3)
    assert.equal(h.starts[0].trigger, 'auto')
    const snapshot = service.snapshot()
    assert.equal(snapshot.claims.length, 1)
    assert.equal(snapshot.claims[0].sessionId, 'session-claim-1')
    assert.equal(service.linkForSession('session-claim-1').number, 3)
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1)
  } finally {
    await cleanup()
  }
})

test('auto-claim off never claims, and enabling it does not claim the backlog', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    h.data.get('tzzs/demo').issues.push(issueRow(4))
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 0)
    await service.updateRepo('tzzs/demo', { autoClaim: true })
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 0)
    h.data.get('tzzs/demo').issues.push(issueRow(5))
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1)
    assert.equal(h.starts[0].number, 5)
  } finally {
    await cleanup()
  }
})

test('a failed auto-claim retries after the backoff and records nothing until it succeeds', async () => {
  const h = harness({ claimError: 'path-missing' })
  const { service, cleanup } = await h.make({ claimRetryMs: 60_000 })
  try {
    await addAndLoad(service, 'tzzs/demo', { autoClaim: true })
    h.data.get('tzzs/demo').issues.push(issueRow(6))
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1)
    assert.equal(service.snapshot().claims.length, 0)
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1, 'backoff suppresses an immediate retry')
    h.advance(60_000)
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 2)
  } finally {
    await cleanup()
  }
})

test('manual Start records an auditable link and reuses a live session', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    const first = await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 })
    assert.deepEqual(first, { ok: true, sessionId: 'session-claim-1', reused: false })
    assert.equal(h.starts[0].trigger, 'manual')
    assert.equal(service.linkForSession('session-claim-1').title, 'Issue 2')
    h.tasks.set('session-claim-1', { state: 'running' })
    const reused = await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 })
    assert.deepEqual(reused, { ok: true, sessionId: 'session-claim-1', reused: true })
    assert.equal(h.starts.length, 1)
    h.tasks.set('session-claim-1', { state: 'ended' })
    const second = await service.startTask({ repoId: 'tzzs/demo', kind: 'pr', number: 10, mode: 'review' })
    assert.equal(second.ok, true)
    assert.equal(second.reused, false)
    assert.equal(h.starts[1].mode, 'review')
    assert.equal(service.snapshot().claims.length, 2)
  } finally {
    await cleanup()
  }
})

test('Start rejects unknown repos, unknown targets, and claimer failures', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    assert.deepEqual(await service.startTask({ repoId: 'nope/nope', kind: 'issue', number: 2 }), { ok: false, error: 'not-found' })
    assert.deepEqual(await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 99 }), { ok: false, error: 'not-found' })
    assert.deepEqual(await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 0 }), { ok: false, error: 'invalid-target' })
    assert.deepEqual(await service.startTask({ repoId: 'tzzs/demo', kind: 'wat', number: 2 }), { ok: false, error: 'invalid-target' })
    const failing = harness({ claimError: 'path-missing' })
    const other = await failing.make()
    try {
      await addAndLoad(other.service)
      assert.deepEqual(
        await other.service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 }),
        { ok: false, error: 'path-missing' },
      )
      assert.equal(other.service.snapshot().claims.length, 0)
    } finally {
      await other.cleanup()
    }
  } finally {
    await cleanup()
  }
})

test('repositories can be removed and their claims remain in the audit', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 })
    assert.equal((await service.removeRepo('tzzs/demo')).ok, true)
    assert.equal(service.snapshot().repos.length, 0)
    assert.equal(service.snapshot().claims.length, 1)
    assert.deepEqual(await service.removeRepo('tzzs/demo'), { ok: false, error: 'not-found' })
  } finally {
    await cleanup()
  }
})

test('a low GitHub quota blocks the refresh and names the limit instead of failing every repo', async () => {
  const h = harness({ quota: async () => ({ remaining: 12, reset: 9_999_999_999_000 }) })
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    const before = h.calls.length
    await service.refresh()
    assert.equal(h.calls.length, before, 'no gh call is made while the quota is low')
    const snapshot = service.snapshot()
    assert.equal(snapshot.github.status, 'error')
    assert.equal(snapshot.github.error, 'rate-limited')
    assert.equal(snapshot.failures.length, 1)
    assert.equal(snapshot.failures[0].error, 'rate-limited')
    assert.equal(snapshot.repos[0].connection, 'error')
  } finally {
    await cleanup()
  }
})

test('enabling auto-claim before the first successful load never releases the backlog', async () => {
  const h = harness()
  h.errors.set('tzzs/demo', 'gh-failed')
  const { service, cleanup } = await h.make()
  try {
    await service.addRepo({ repo: 'tzzs/demo', path: 'E:\workspaces\demo' })
    await service.refresh('tzzs/demo')
    assert.equal(service.snapshot().repos[0].connection, 'error')
    await service.updateRepo('tzzs/demo', { autoClaim: true })
    h.errors.delete('tzzs/demo')
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 0, 'the first successful load baselines the backlog')
    h.data.get('tzzs/demo').issues.push(issueRow(9))
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1)
    assert.equal(h.starts[0].number, 9)
  } finally {
    await cleanup()
  }
})

test('two concurrent starts for one target share one session', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    const [first, second] = await Promise.all([
      service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 }),
      service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 }),
    ])
    assert.equal(h.starts.length, 1)
    assert.equal(first.ok, true)
    assert.equal(second.ok, true)
    assert.equal(first.sessionId, second.sessionId)
    assert.equal(first.reused, false)
    assert.equal(second.reused, true)
  } finally {
    await cleanup()
  }
})

test('a watermark write failure keeps the fetched rows and the connected state', async () => {
  const h = harness()
  const { service, store, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    store.markSeen = async () => { throw Object.assign(new Error('disk'), { code: 'EPERM' }) }
    await service.refresh('tzzs/demo')
    const repo = service.snapshot().repos[0]
    assert.equal(repo.connection, 'connected')
    assert.equal(repo.issues.length, 2)
  } finally {
    await cleanup()
  }
})

test('a failed repository save is reported instead of a fake success', async () => {
  const h = harness()
  const { service, store, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    store.updateRepo = async () => { throw Object.assign(new Error('disk'), { code: 'EPERM' }) }
    assert.deepEqual(await service.updateRepo('tzzs/demo', { autoClaim: true }), { ok: false, error: 'persist-failed' })
  } finally {
    await cleanup()
  }
})

test('the timed refresh is armed on init and cleared on dispose', async () => {
  const timers = []
  const cleared = []
  const h = harness()
  const { store, cleanup } = await h.make()
  try {
    const service = createWatchService({
      store,
      gh: h.gh,
      claimer: h.claimer,
      getTask: () => undefined,
      now: h.now,
      logger: { warn() {} },
      autoStart: true,
      refreshMs: 5000,
      setInterval: (fn, ms) => { timers.push({ fn, ms }); return 7 },
      clearInterval: (id) => { cleared.push(id) },
    })
    await service.init()
    assert.equal(timers.length, 1)
    assert.equal(timers[0].ms, 5000)
    service.dispose()
    assert.deepEqual(cleared, [7])
  } finally {
    await cleanup()
  }
})

test('a claim whose prompt failed is still recorded in the audit', async () => {
  const h = harness()
  h.claimer.start = async (input) => ({ ok: false, error: 'prompt-failed', sessionId: 'session-orphan' })
  const { service, cleanup } = await h.make()
  try {
    await addAndLoad(service)
    const result = await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 })
    assert.deepEqual(result, { ok: false, error: 'prompt-failed', sessionId: 'session-orphan' })
    const claims = service.snapshot().claims
    assert.equal(claims.length, 1)
    assert.equal(claims[0].sessionId, 'session-orphan')
  } finally {
    await cleanup()
  }
})

test('three healthy repositories and one failed one keep their independent data', async () => {
  const h = harness()
  for (const name of ['alpha', 'beta', 'gamma']) {
    h.data.set(`tzzs/${name}`, { issues: [issueRow(1)], prs: [prRow(1)] })
  }
  h.data.set('tzzs/broken', { issues: [], prs: [] })
  h.errors.set('tzzs/broken', 'gh-auth')
  const { service, cleanup } = await h.make()
  try {
    for (const name of ['alpha', 'beta', 'gamma', 'broken']) {
      await service.addRepo({ repo: `tzzs/${name}`, path: `E:\workspaces\${name}` })
    }
    await service.refresh()
    const snapshot = service.snapshot()
    for (const name of ['alpha', 'beta', 'gamma']) {
      const repo = snapshot.repos.find((entry) => entry.id === `tzzs/${name}`)
      assert.equal(repo.connection, 'connected')
      assert.equal(repo.issues.length, 1)
      assert.equal(repo.prs.length, 1)
    }
    const broken = snapshot.repos.find((entry) => entry.id === 'tzzs/broken')
    assert.equal(broken.connection, 'error')
    assert.equal(snapshot.failures.length, 1)
    assert.equal(snapshot.failures[0].repoName, 'broken')
    assert.equal(snapshot.failures[0].category, 'gh-auth')
  } finally {
    await cleanup()
  }
})

test('retry after a partial failure fetches only the failed repository', async () => {
  const h = harness()
  for (const name of ['alpha', 'beta', 'gamma']) {
    h.data.set(`tzzs/${name}`, { issues: [issueRow(1)], prs: [] })
  }
  h.errors.set('tzzs/gamma', 'rate-limited')
  const { service, cleanup } = await h.make()
  try {
    for (const name of ['alpha', 'beta', 'gamma']) {
      await service.addRepo({ repo: `tzzs/${name}`, path: `E:\workspaces\${name}` })
    }
    await service.refresh()
    const counts = new Map()
    for (const id of h.calls) counts.set(id, (counts.get(id) ?? 0) + 1)
    h.errors.delete('tzzs/gamma')
    await service.refresh('tzzs/gamma')
    const after = new Map()
    for (const id of h.calls) after.set(id, (after.get(id) ?? 0) + 1)
    assert.equal(after.get('tzzs/alpha'), counts.get('tzzs/alpha'))
    assert.equal(after.get('tzzs/beta'), counts.get('tzzs/beta'))
    assert.equal(after.get('tzzs/gamma'), counts.get('tzzs/gamma') + 1)
    assert.deepEqual(service.snapshot().failures, [])
  } finally {
    await cleanup()
  }
})

test('a local checkout failure names the reason without calling gh for that repo', async () => {
  const h = harness()
  h.data.set('tzzs/healthy', { issues: [issueRow(1)], prs: [] })
  const { service, cleanup } = await h.make({
    probeLocal: async (repo) => (repo.id === 'tzzs/demo'
      ? { ok: false, error: 'no-remote', detail: 'origin is not a GitHub remote' }
      : { ok: true }),
  })
  try {
    await service.addRepo({ repo: 'tzzs/demo', path: 'E:\workspaces\demo' })
    await service.addRepo({ repo: 'tzzs/healthy', path: 'E:\workspaces\healthy' })
    await service.refresh()
    const snapshot = service.snapshot()
    const demo = snapshot.repos.find((repo) => repo.id === 'tzzs/demo')
    assert.equal(demo.connection, 'error')
    assert.equal(demo.issues.length, 0)
    assert.equal(snapshot.failures[0].category, 'no-remote')
    assert.equal(h.calls.includes('tzzs/demo'), false, 'gh is not called for a broken checkout')
    assert.equal(snapshot.repos.find((repo) => repo.id === 'tzzs/healthy').issues.length, 1)
  } finally {
    await cleanup()
  }
})

test('the self-check lists only repositories that are actually invalid', async () => {
  const h = harness()
  const checked = []
  h.gh.checkRepo = async (repo) => {
    checked.push(repo.id)
    if (repo.id === 'tzzs/missing') {
      throw Object.assign(new Error('not found'), { code: 'repo-not-found', detail: 'HTTP 404: Not Found' })
    }
    if (repo.id === 'tzzs/limited') {
      throw Object.assign(new Error('rate limited'), { code: 'rate-limited' })
    }
    return { ok: true }
  }
  const { service, cleanup } = await h.make({
    probeLocal: async (repo) => {
      if (repo.id === 'tzzs/demo') return { ok: false, error: 'no-remote', detail: 'origin is not a GitHub remote' }
      if (repo.id === 'tzzs/hostless') return { ok: false, error: 'host-disconnected', detail: 'path missing' }
      return { ok: true }
    },
  })
  try {
    for (const name of ['healthy', 'missing', 'limited', 'demo', 'hostless']) {
      const added = await service.addRepo({ repo: `tzzs/${name}`, path: `E:\workspaces\${name}` })
      assert.equal(added.ok, true)
    }
    const result = await service.verifyRepos()
    assert.equal(result.ok, true)
    assert.deepEqual(result.invalid.map((item) => item.repoId).sort(), [
      'tzzs/demo', 'tzzs/hostless', 'tzzs/missing',
    ])
    assert.equal(result.invalid.find((item) => item.repoId === 'tzzs/missing').category, 'repo-not-found')
    assert.equal(result.invalid.find((item) => item.repoId === 'tzzs/demo').category, 'no-remote')
    assert.equal(result.invalid.some((item) => item.repoId === 'tzzs/limited'), false)
    assert.equal(checked.includes('tzzs/demo'), false)
    assert.equal(checked.includes('tzzs/hostless'), false)
    assert.equal(checked.includes('tzzs/healthy'), true)
  } finally {
    await cleanup()
  }
})

test('the settings snapshot exposes the DSH default and a configured root', async () => {
  const h = harness()
  const { service, cleanup } = await h.make({
    getDefaultProjectRoot: () => 'E:\Users\me\Documents\deepseek-harness\default-workspace',
  })
  const projectRoot = await tempDir()
  try {
    assert.deepEqual(service.settingsSnapshot(), {
      projectRoot: null,
      defaultProjectRoot: 'E:\Users\me\Documents\deepseek-harness\default-workspace',
      effectiveProjectRoot: 'E:\Users\me\Documents\deepseek-harness\default-workspace',
    })
    const saved = await service.saveSettings({ projectRoot: projectRoot.dir })
    assert.equal(saved.ok, true)
    assert.equal(saved.settings.projectRoot, projectRoot.dir)
    assert.equal(saved.settings.effectiveProjectRoot, projectRoot.dir)
    const reset = await service.saveSettings({ projectRoot: null })
    assert.equal(reset.ok, true)
    assert.equal(reset.settings.effectiveProjectRoot, 'E:\Users\me\Documents\deepseek-harness\default-workspace')
  } finally {
    await projectRoot.cleanup()
    await cleanup()
  }
})

test('saving a missing project root is an explicit error and can create it', async () => {
  const h = harness()
  const { service, cleanup } = await h.make()
  const parent = await tempDir()
  try {
    const missingPath = join(parent.dir, 'missing-root')
    const missing = await service.saveSettings({ projectRoot: missingPath })
    assert.equal(missing.ok, false)
    assert.equal(missing.error, 'path-missing')
    const created = await service.saveSettings({ projectRoot: missingPath, create: true })
    assert.equal(created.ok, true)
    assert.equal(created.settings.projectRoot, missingPath)
    const invalid = await service.saveSettings({ projectRoot: 'relative/path' })
    assert.equal(invalid.ok, false)
    assert.equal(invalid.error, 'invalid-path')
  } finally {
    await parent.cleanup()
    await cleanup()
  }
})

test('a failed settings write is an explicit persistence error, not a fake success', async () => {
  const root = await tempDir()
  try {
    const store = {
      settings: () => ({ projectRoot: null }),
      updateSettings: async () => { throw Object.assign(new Error('disk full'), { code: 'EIO' }) },
    }
    const service = createWatchService({
      store,
      getDefaultProjectRoot: () => '/default',
      autoStart: false,
    })
    const result = await service.saveSettings({ projectRoot: root.dir })
    assert.deepEqual(result, { ok: false, error: 'persist-failed' })
    assert.equal((await service.saveSettings({ projectRoot: null })).error, 'persist-failed')
  } finally {
    await root.cleanup()
  }
})

test('a rejected real store write does not become the effective project root', async () => {
  const root = await tempDir()
  try {
    const blocker = join(root.dir, 'blocker')
    await writeFile(blocker, 'not a directory')
    const store = createWatchStore({ filePath: join(blocker, 'watch.json') })
    const service = createWatchService({
      store,
      getDefaultProjectRoot: () => '/default',
      autoStart: false,
    })
    const result = await service.saveSettings({ projectRoot: root.dir })
    assert.equal(result.ok, false)
    assert.equal(result.error, 'persist-failed')
    assert.deepEqual(service.settingsSnapshot(), {
      projectRoot: null,
      defaultProjectRoot: '/default',
      effectiveProjectRoot: '/default',
    })
  } finally {
    await root.cleanup()
  }
})

test('a saved project root is passed to the next claim preparation', async () => {
  const prepared = []
  const h = harness()
  const { service, cleanup } = await h.make({
    prepareRepo: async (repo, options) => {
      prepared.push({ repo, options })
      return {
        ok: true,
        repoPath: join(options.projectRoot, 'demo'),
        worktreePath: join(options.projectRoot, 'demo', '.agents', 'worktrees', 'issue-1'),
        branch: 'feat/issue-1',
        cloned: true,
        reused: false,
      }
    },
  })
  const root = await tempDir()
  try {
    await addAndLoad(service)
    const saved = await service.saveSettings({ projectRoot: root.dir })
    assert.equal(saved.ok, true)
    const started = await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 1 })
    assert.equal(started.ok, true)
    assert.equal(prepared.length, 1)
    assert.equal(prepared[0].options.projectRoot, root.dir)
    assert.equal(started.sessionId, 'session-claim-1')
  } finally {
    await root.cleanup()
    await cleanup()
  }
})

test('a manual start claims the prepared worktree and saves the checkout path', async () => {
  const h = harness()
  const prepared = {
    ok: true,
    repoPath: 'E:\projects\demo',
    worktreePath: 'E:\projects\demo\.agents\worktrees\issue-2',
    branch: 'feat/issue-2',
    cloned: true,
    reused: false,
  }
  const { service, store, cleanup } = await h.make({ prepareRepo: async () => prepared })
  try {
    await addAndLoad(service)
    const result = await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 })
    assert.equal(result.ok, true)
    assert.equal(h.starts.length, 1)
    assert.equal(h.starts[0].repo.path, prepared.worktreePath)
    assert.equal(h.starts[0].repo.checkoutPath, prepared.repoPath)
    assert.equal(h.starts[0].repo.branch, 'feat/issue-2')
    assert.equal(store.repos()[0].path, prepared.repoPath)
  } finally {
    await cleanup()
  }
})

test('a preparation failure blocks the claim with the preparation error', async () => {
  const h = harness()
  const { service, cleanup } = await h.make({
    prepareRepo: async () => ({ ok: false, error: 'worktree-conflict' }),
  })
  try {
    await addAndLoad(service)
    const result = await service.startTask({ repoId: 'tzzs/demo', kind: 'issue', number: 2 })
    assert.deepEqual(result, { ok: false, error: 'worktree-conflict' })
    assert.equal(h.starts.length, 0)
  } finally {
    await cleanup()
  }
})

test('auto-claim starts the session in the prepared worktree', async () => {
  const h = harness()
  const prepared = {
    ok: true,
    repoPath: 'E:\projects\demo',
    worktreePath: 'E:\projects\demo\.agents\worktrees\issue-3',
    branch: 'feat/issue-3',
    cloned: false,
    reused: false,
  }
  const { service, cleanup } = await h.make({
    prepareRepo: async () => prepared,
    autoStart: false,
  })
  try {
    await addAndLoad(service, 'tzzs/demo', { autoClaim: true })
    h.data.get('tzzs/demo').issues.push(issueRow(3))
    await service.refresh('tzzs/demo')
    assert.equal(h.starts.length, 1)
    assert.equal(h.starts[0].trigger, 'auto')
    assert.equal(h.starts[0].repo.path, prepared.worktreePath)
  } finally {
    await cleanup()
  }
})
