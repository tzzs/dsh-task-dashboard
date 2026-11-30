import assert from 'node:assert/strict'
import { join } from 'node:path'
import test from 'node:test'
import { createWorktreePreparer } from '../lib/watch/worktree.js'

function fakeExec(state) {
  const calls = []
  const exec = (file, args, options, callback) => {
    calls.push({ file, args })
    const respond = (stdout = '', error = null) => queueMicrotask(() => callback(error, stdout, error?.stderr ?? ''))
    if (file === 'gh') {
      if (state.cloneError) {
        respond('', Object.assign(new Error('clone failed'), { stderr: state.cloneError }))
        return
      }
      const target = args[3]
      state.paths.add(target)
      state.git = true
      state.origin = `https://github.com/${state.repoId}.git`
      respond('cloned\n')
      return
    }
    const rest = args.slice(2)
    if (rest[0] === 'rev-parse' && rest[1] === '--is-inside-work-tree') {
      if (!state.git) respond('', Object.assign(new Error('not a repo'), { code: 128 }))
      else respond('true\n')
      return
    }
    if (rest[0] === 'remote' && rest[1] === 'get-url') {
      if (!state.origin) respond('', Object.assign(new Error('no remote'), { code: 2 }))
      else respond(`${state.origin}\n`)
      return
    }
    if (rest[0] === 'fetch') {
      if (state.fetchError) respond('', Object.assign(new Error('fetch failed'), { code: 1 }))
      else respond('')
      return
    }
    if (rest[0] === 'worktree' && rest[1] === 'list') {
      respond(state.worktrees ?? '')
      return
    }
    if (rest[0] === 'show-ref') {
      if (state.branchExists) respond('')
      else respond('', Object.assign(new Error('missing'), { code: 1 }))
      return
    }
    if (rest[0] === 'rev-parse' && rest[1] === '--verify') {
      respond('origin/main\n')
      return
    }
    if (rest[0] === 'worktree' && rest[1] === 'add') {
      const path = rest[2] === '-b' ? rest[4] : rest[2]
      state.paths.add(path)
      state.worktrees = `worktree ${path}\nbranch refs/heads/${state.branch}\n`
      respond('')
      return
    }
    respond('')
  }
  return { exec, calls }
}

function fixture(overrides = {}) {
  const root = 'E:\\projects'
  const repoPath = join(root, 'demo')
  const state = {
    paths: new Set([root]),
    git: false,
    origin: null,
    repoId: 'tzzs/demo',
    worktrees: '',
    branch: null,
    branchExists: false,
    cloneError: null,
    fetchError: null,
    filePath: null,
    ...overrides,
  }
  const { exec, calls } = fakeExec(state)
  const preparer = createWorktreePreparer({
    exec,
    platform: 'win32',
    exists: (path) => state.paths.has(path),
    stat: (path) => {
      if (state.filePath === path) return { isDirectory: () => false }
      if (!state.paths.has(path)) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      return { isDirectory: () => true }
    },
    access: () => {},
    mkdir: (path) => { state.paths.add(path) },
    probe: () => {},
  })
  return { state, calls, preparer, root, repoPath }
}

test('an existing checkout is fetched, never cloned, and gets a stable worktree', async () => {
  const f = fixture()
  f.state.paths.add(f.repoPath)
  f.state.git = true
  f.state.origin = 'https://github.com/tzzs/demo.git'
  const repo = { id: 'tzzs/demo', name: 'demo', path: f.repoPath }
  const result = await f.preparer.prepare(repo, { kind: 'issue', number: 2, projectRoot: f.root })
  assert.equal(result.ok, true)
  assert.equal(result.cloned, false)
  assert.equal(result.repoPath, f.repoPath)
  assert.equal(result.worktreePath, join(f.repoPath, '.agents', 'worktrees', 'issue-2'))
  assert.equal(result.branch, 'feat/issue-2')
  assert.equal(f.calls.filter((call) => call.file === 'gh').length, 0)
  assert.ok(f.calls.some((call) => call.args.includes('fetch')))
  assert.ok(f.calls.some((call) => call.args.includes('-b') && call.args.includes('feat/issue-2')))
})

test('a missing checkout is cloned with gh into the project root, then worktreed', async () => {
  const f = fixture()
  const repo = { id: 'tzzs/demo', name: 'demo', path: '' }
  const result = await f.preparer.prepare(repo, { kind: 'issue', number: 7, projectRoot: f.root })
  assert.equal(result.ok, true)
  assert.equal(result.cloned, true)
  assert.equal(result.repoPath, join(f.root, 'demo'))
  assert.equal(result.worktreePath, join(f.root, 'demo', '.agents', 'worktrees', 'issue-7'))
  assert.equal(result.branch, 'feat/issue-7')
  assert.deepEqual(f.calls.find((call) => call.file === 'gh').args, ['repo', 'clone', 'tzzs/demo', join(f.root, 'demo')])
})

test('a clone target that already is the right git repository is reused, not cloned again', async () => {
  const f = fixture({ git: true, origin: 'git@github.com:tzzs/demo.git' })
  f.state.paths.add(join(f.root, 'demo'))
  const repo = { id: 'tzzs/demo', name: 'demo', path: '' }
  const result = await f.preparer.prepare(repo, { kind: 'issue', number: 2, projectRoot: f.root })
  assert.equal(result.ok, true)
  assert.equal(result.cloned, false)
  assert.equal(f.calls.filter((call) => call.file === 'gh').length, 0)
})

test('a missing checkout without a project root is an explicit error', async () => {
  const f = fixture()
  const result = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: '' }, { kind: 'issue', number: 2, projectRoot: '' })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'project-root-missing')
})

test('an existing directory that is not a git repository is never overwritten', async () => {
  const f = fixture()
  f.state.paths.add(f.repoPath)
  const result = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: f.repoPath }, { kind: 'issue', number: 2 })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'checkout-conflict')
  assert.equal(f.calls.filter((call) => call.file === 'gh').length, 0)
})

test('a checkout whose origin names another repository is a conflict', async () => {
  const f = fixture({ git: true, origin: 'https://github.com/tzzs/other.git' })
  f.state.paths.add(f.repoPath)
  const result = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: f.repoPath }, { kind: 'issue', number: 2 })
  assert.equal(result.error, 'checkout-conflict')
})

test('a failed fetch is reported without touching the worktree', async () => {
  const f = fixture({ git: true, origin: 'https://github.com/tzzs/demo.git', fetchError: true })
  f.state.paths.add(f.repoPath)
  const result = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: f.repoPath }, { kind: 'issue', number: 2 })
  assert.equal(result.error, 'fetch-failed')
})

test('an existing registered worktree is reused; a foreign directory is a conflict', async () => {
  const f = fixture({ git: true, origin: 'https://github.com/tzzs/demo.git' })
  f.state.paths.add(f.repoPath)
  const worktree = join(f.repoPath, '.agents', 'worktrees', 'issue-2')
  f.state.paths.add(worktree)
  f.state.worktrees = `worktree ${worktree}\nbranch refs/heads/feat/issue-2\n`
  const reused = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: f.repoPath }, { kind: 'issue', number: 2 })
  assert.equal(reused.ok, true)
  assert.equal(reused.reused, true)
  assert.equal(f.calls.some((call) => call.args.includes('add')), false)

  f.state.worktrees = ''
  const conflict = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: f.repoPath }, { kind: 'issue', number: 2 })
  assert.equal(conflict.error, 'worktree-conflict')
})

test('branch and worktree names are stable across issue and PR modes', () => {
  const { targetNames } = createWorktreePreparer()
  assert.deepEqual(targetNames('issue', 12), { taskId: 'issue-12', branch: 'feat/issue-12' })
  assert.deepEqual(targetNames('pr', 5, 'review'), { taskId: 'pr-5-review', branch: 'review/pr-5' })
  assert.deepEqual(targetNames('pr', 5, 'fix'), { taskId: 'pr-5-fix', branch: 'fix/pr-5' })
  assert.deepEqual(targetNames('pr', 5, 'work'), { taskId: 'pr-5', branch: 'feat/pr-5' })
})

test('a clone failure is explicit and does not pretend to have a checkout', async () => {
  const f = fixture({ cloneError: 'HTTP 403: Resource not accessible' })
  const result = await f.preparer.prepare({ id: 'tzzs/demo', name: 'demo', path: '' }, { kind: 'issue', number: 2, projectRoot: f.root })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'clone-failed')
})
