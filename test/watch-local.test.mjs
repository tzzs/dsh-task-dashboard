import assert from 'node:assert/strict'
import test from 'node:test'
import { createLocalProbe, parseGithubRemote } from '../lib/watch/local.js'

const repo = { id: 'tzzs/demo', path: 'E:\\workspaces\\demo' }

function execWith({ url = 'https://github.com/tzzs/demo.git', error = null } = {}) {
  const calls = []
  const exec = (file, args, options, callback) => {
    calls.push({ file, args, options })
    queueMicrotask(() => {
      if (error !== null) callback(error, '', '')
      else callback(null, `${url}\n`, '')
    })
  }
  return { exec, calls }
}

test('GitHub remotes parse from HTTPS and SSH spellings', () => {
  assert.equal(parseGithubRemote('https://github.com/TZZS/Demo.git'), 'tzzs/demo')
  assert.equal(parseGithubRemote('http://github.com/tzzs/demo'), 'tzzs/demo')
  assert.equal(parseGithubRemote('git@github.com:tzzs/demo.git'), 'tzzs/demo')
  assert.equal(parseGithubRemote('ssh://git@github.com/tzzs/demo.git'), 'tzzs/demo')
  assert.equal(parseGithubRemote('https://gitlab.com/tzzs/demo.git'), null)
  assert.equal(parseGithubRemote('not a url'), null)
  assert.equal(parseGithubRemote(''), null)
})

test('a repository without a local path skips the checkout probe', async () => {
  const probe = createLocalProbe({ exec: () => { throw new Error('must not run') } })
  assert.deepEqual(await probe.probe({ id: 'tzzs/demo', path: '' }), { ok: true })
})

test('the probe reads the origin of the watched checkout', async () => {
  const { exec, calls } = execWith()
  const probe = createLocalProbe({
    exec,
    stat: () => ({ isDirectory: () => true }),
  })
  assert.deepEqual(await probe.probe(repo), { ok: true })
  assert.deepEqual(calls[0].args, ['-C', repo.path, 'remote', 'get-url', 'origin'])
  assert.equal(calls[0].file, 'git')
})

test('a missing directory or non-directory is an unreachable host', async () => {
  const missing = createLocalProbe({
    exec: execWith().exec,
    stat: () => { throw Object.assign(new Error('gone'), { code: 'ENOENT' }) },
  })
  assert.deepEqual(await missing.probe(repo), {
    ok: false, error: 'host-disconnected', detail: 'stat ENOENT',
  })
  const file = createLocalProbe({
    exec: execWith().exec,
    stat: () => ({ isDirectory: () => false }),
  })
  assert.equal((await file.probe(repo)).error, 'host-disconnected')
})

test('a missing git binary is an unreachable host, not a remote error', async () => {
  const probe = createLocalProbe({
    exec: execWith({ error: Object.assign(new Error('spawn git ENOENT'), { code: 'ENOENT' }) }).exec,
    stat: () => ({ isDirectory: () => true }),
  })
  const result = await probe.probe(repo)
  assert.equal(result.error, 'host-disconnected')
  assert.equal(result.detail, 'git not found')
})

test('a checkout without a GitHub origin is a no-remote failure', async () => {
  const failedGit = createLocalProbe({
    exec: execWith({ error: Object.assign(new Error('no remote'), { code: 2 }) }).exec,
    stat: () => ({ isDirectory: () => true }),
  })
  assert.equal((await failedGit.probe(repo)).error, 'no-remote')

  const gitlab = createLocalProbe({
    exec: execWith({ url: 'https://gitlab.com/tzzs/demo.git' }).exec,
    stat: () => ({ isDirectory: () => true }),
  })
  assert.equal((await gitlab.probe(repo)).error, 'no-remote')
})

test('a checkout whose origin names another repository is a mismatch', async () => {
  const probe = createLocalProbe({
    exec: execWith({ url: 'git@github.com:tzzs/other.git' }).exec,
    stat: () => ({ isDirectory: () => true }),
  })
  const result = await probe.probe(repo)
  assert.equal(result.error, 'remote-mismatch')
  assert.match(result.detail, /tzzs\/other/)
})
