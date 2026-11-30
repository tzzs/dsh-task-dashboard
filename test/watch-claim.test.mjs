import assert from 'node:assert/strict'
import test from 'node:test'
import { claimMessage, createClaimer } from '../lib/watch/claim.js'

const repo = { id: 'tzzs/demo', owner: 'tzzs', name: 'demo', path: 'E:\\workspaces\\demo' }

function agents(overrides = {}) {
  const calls = []
  const messages = []
  const registry = {
    async create(options) {
      calls.push(options)
      return {
        agent: {
          followup(message) { messages.push(message) },
        },
      }
    },
    ...overrides,
  }
  return { registry, calls, messages }
}

test('the claim message names the target, the checkout, and forbids merging', () => {  const message = claimMessage({
    repo, kind: 'issue', number: 2, title: 'Add export', url: 'https://github.com/tzzs/demo/issues/2',
  }, { randomId: () => 'message-1' })
  assert.equal(message.id, 'message-1')
  assert.equal(message.role, 'user')
  assert.equal(message.source.kind, 'user')
  const text = message.content[0].text
  assert.match(text, /issue #2 — Add export/)
  assert.match(text, /tzzs\/demo/)
  assert.match(text, /E:\\workspaces\\demo/)
  assert.match(text, /Do not merge pull requests/)
  assert.equal(message.content[0].type, 'text')

  const auto = claimMessage({
    repo, kind: 'issue', number: 2, title: 'Add export', trigger: 'auto',
  }, { randomId: () => 'message-2' })
  assert.match(auto.content[0].text, /auto-claim is enabled/)

  const review = claimMessage({
    repo, kind: 'pr', number: 12, title: 'Icons', mode: 'review',
  }, { randomId: () => 'message-3' })
  assert.match(review.content[0].text, /Review this pull request/)
  assert.match(review.content[0].text, /Do not merge/)
})

test('claiming creates one ordinary session in the checkout and sends one message', async () => {
  const { registry, calls, messages } = agents()
  const claimer = createClaimer({
    getAgents: () => registry,
    pathExists: () => true,
    randomId: () => 'fixed-id',
    logger: { warn() {} },
  })
  const result = await claimer.start({
    repo, kind: 'issue', number: 2, title: 'Add export', url: 'https://x.test/2',
  })
  assert.deepEqual(result, { ok: true, sessionId: 'session-fixed-id' })
  assert.deepEqual(calls, [{ sessionId: 'session-fixed-id', meta: { cwd: 'E:\\workspaces\\demo' } }])
  assert.equal(messages.length, 1)
  assert.equal(messages[0].role, 'user')
  assert.match(messages[0].content[0].text, /GitHub issue #2/)
})

test('a missing checkout, a missing registry, or a create failure starts nothing', async () => {
  const missingPath = createClaimer({
    getAgents: () => agents().registry,
    pathExists: () => false,
    randomId: () => 'x',
    logger: { warn() {} },
  })
  assert.deepEqual(await missingPath.start({ repo, kind: 'issue', number: 2, title: 'x' }), { ok: false, error: 'path-missing' })

  const noAgents = createClaimer({ getAgents: () => undefined, pathExists: () => true, logger: { warn() {} } })
  const noRegistry = await noAgents.start({ repo, kind: 'issue', number: 2, title: 'x' })
  assert.equal(noRegistry.ok, false)
  assert.equal(noRegistry.error, 'agent-unavailable')

  const failing = createClaimer({
    getAgents: () => ({
      async create() { const error = new Error('boom'); error.code = 'E_BOOM'; throw error },
    }),
    pathExists: () => true,
    randomId: () => 'x',
    logger: { warn() {} },
  })
  const broken = await failing.start({ repo, kind: 'issue', number: 2, title: 'x' })
  assert.equal(broken.ok, false)
  assert.equal(broken.error, 'create-failed')

  const invalid = await failing.start({ repo, kind: 'nonsense', number: 2, title: 'x' })
  assert.deepEqual(invalid, { ok: false, error: 'invalid-target' })
})

test('the Host Session API is the preferred orchestration entry', async () => {
  const created = []
  const prompts = []
  const controller = {
    async create(request) {
      created.push(request)
      return { sessionId: request.sessionId, agentPreset: undefined }
    },
    async prompt(request, signal) {
      prompts.push({ request, aborted: signal?.aborted })
      return { accepted: true }
    },
  }
  const claimer = createClaimer({
    getSessionController: () => controller,
    getAgents: () => { throw new Error('the registry must not be reached') },
    pathExists: () => true,
    randomId: () => 'host-id',
    logger: { warn() {} },
  })
  const result = await claimer.start({ repo, kind: 'issue', number: 2, title: 'Add export' })
  assert.deepEqual(result, { ok: true, sessionId: 'session-host-id' })
  assert.deepEqual(created, [{ sessionId: 'session-host-id', cwd: repo.path }])
  assert.equal(prompts.length, 1)
  assert.equal(prompts[0].request.sessionId, 'session-host-id')
  assert.equal(prompts[0].request.mode, 'queue')
  assert.equal(prompts[0].aborted, false)
  assert.match(prompts[0].request.content[0].text, /GitHub issue #2/)
  assert.match(prompts[0].request.content[0].text, /Do not merge/)
})

test('the registry fallback carries the default model route', async () => {
  const calls = []
  const claimer = createClaimer({
    getAgents: () => ({
      async create(options) {
        calls.push(options)
        return { agent: { followup() {} } }
      },
    }),
    getAgentOptions: () => ({ provider: 'fake', model: 'fake-model' }),
    pathExists: () => true,
    randomId: () => 'fallback-id',
    logger: { warn() {} },
  })
  assert.deepEqual(await claimer.start({ repo, kind: 'pr', number: 12, title: 'Icons' }), { ok: true, sessionId: 'session-fallback-id' })
  assert.equal(calls[0].agentOptions.provider, 'fake')
  assert.equal(calls[0].meta.cwd, repo.path)
})

test('no orchestration entry at all is an explicit failure', async () => {
  const claimer = createClaimer({ pathExists: () => true, logger: { warn() {} } })
  const failure = await claimer.start({ repo, kind: 'issue', number: 2, title: 'x' })
  assert.equal(failure.ok, false)
  assert.equal(failure.error, 'agent-unavailable')
})

test('a prompt failure still reports the created session so it can be audited', async () => {
  const controller = {
    async create() { return { sessionId: 'session-made' } },
    async prompt() { throw Object.assign(new Error('busy'), { code: 'session/agent-busy' }) },
  }
  const claimer = createClaimer({
    getSessionController: () => controller,
    pathExists: () => true,
    randomId: () => 'made',
    logger: { warn() {} },
  })
  const result = await claimer.start({ repo, kind: 'issue', number: 2, title: 'x' })
  assert.equal(result.ok, false)
  assert.equal(result.error, 'prompt-failed')
  assert.equal(result.sessionId, 'session-made')
})

test('the claim message names the prepared worktree and branch', () => {
  const message = claimMessage({
    repo: { ...repo, path: 'E:/projects/demo/.agents/worktrees/issue-2', checkoutPath: 'E:/projects/demo', branch: 'feat/issue-2' },
    kind: 'issue', number: 2, title: 'Add export',
  }, { randomId: () => 'message-worktree' })
  const text = message.content[0].text
  assert.match(text, /Repository checkout: E:\/projects\/demo/)
  assert.match(text, /Worktree: E:\/projects\/demo\/\.agents\/worktrees\/issue-2/)
  assert.match(text, /Branch: feat\/issue-2/)
})
