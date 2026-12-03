/**
 * The single orchestration entry Task Watch uses to turn an issue or PR into
 * work: the DSH Agent registry creates an ordinary session in the repository
 * checkout and the new agent receives one user message. The plugin never runs
 * its own agent loop, never appends to the log, and never merges anything.
 */

import { randomUUID } from 'node:crypto'
import { statSync } from 'node:fs'
import { cleanText } from '../redact.js'

function promptFor({ repo, kind, number, title, url, trigger, mode }) {
  const target = kind === 'pr' ? 'pull request' : 'issue'
  const heading = `GitHub ${target} #${number} — ${title}`
  const lines = [
    heading,
    `Repository: ${repo.owner}/${repo.name}`,
  ]
  if (url) lines.push(`URL: ${url}`)
  if (repo.checkoutPath) lines.push(`Repository checkout: ${repo.checkoutPath}`)
  if (repo.branch) lines.push(`Branch: ${repo.branch}`)
  if (repo.path) lines.push(`${repo.checkoutPath ? 'Worktree' : 'Local checkout'}: ${repo.path}`)
  if (kind === 'pr' && mode === 'review') {
    lines.push('Review this pull request. Leave findings in this session. Do not merge the pull request.')
  } else if (kind === 'pr') {
    lines.push('Continue the work on this pull request. Do not merge the pull request; request review when it is ready.')
  } else {
    lines.push('Work on this issue in the local checkout. Do not merge pull requests; open or update a pull request for review when the work is ready.')
  }
  if (trigger === 'auto') {
    lines.push('Task Watch opened this session automatically because auto-claim is enabled for this repository.')
  }
  return lines.join('\n')
}

/** Build the immutable user message the agent receives. */
export function claimMessage(input, options = {}) {
  const id = typeof options.randomId === 'function' ? String(options.randomId()) : randomUUID()
  const repo = input.repo
  const text = promptFor({
    repo,
    kind: input.kind,
    number: Number(input.number),
    title: cleanText(input.title, 200, { oneLine: true }),
    url: typeof input.url === 'string' && /^https?:\/\//i.test(input.url) ? input.url.slice(0, 500) : '',
    trigger: input.trigger === 'auto' ? 'auto' : 'manual',
    mode: input.mode === 'review' || input.mode === 'fix' ? input.mode : 'work',
  })
  return {
    id,
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'user' },
  }
}

function defaultPathExists(path) {
  if (typeof path !== 'string' || path.length === 0) return false
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/**
 * @param options.getSessionController - returns the Host Session API or undefined.
 * @param options.getAgents - returns the DSH Agent registry or undefined.
 * @param options.getAgentOptions - returns a model route for the registry fallback.
 * @param options.pathExists - checkout validator, injected in tests.
 * @param options.randomId - identity source, injected in tests.
 */
export function createClaimer({
  getSessionController = () => undefined,
  getAgents = () => undefined,
  getAgentOptions = () => undefined,
  pathExists = defaultPathExists,
  randomId = randomUUID,
  logger = console,
} = {}) {
  async function start(input) {
    const repo = input?.repo
    const kind = input?.kind === 'pr' ? 'pr' : input?.kind === 'issue' ? 'issue' : null
    const number = Number(input?.number)
    if (repo === null || typeof repo !== 'object' || kind === null
      || !Number.isInteger(number) || number <= 0) {
      return { ok: false, error: 'invalid-target' }
    }
    if (typeof repo.path !== 'string' || repo.path.length === 0 || pathExists(repo.path) !== true) {
      return { ok: false, error: 'path-missing' }
    }
    const controller = getSessionController()
    const hasController = typeof controller?.create === 'function'
    const agents = hasController ? null : getAgents()
    if (!hasController && typeof agents?.create !== 'function') {
      return { ok: false, error: 'agent-unavailable' }
    }
    const sessionId = `session-${String(randomId())}`
    try {
      if (hasController) {
        const created = await controller.create({ sessionId, cwd: repo.path })
        const target = typeof created?.sessionId === 'string' && created.sessionId.length > 0
          ? created.sessionId
          : typeof created?.id === 'string' && created.id.length > 0 ? created.id : sessionId
        try {
          await controller.prompt({
            requestId: `task-watch-${String(randomId())}`,
            sessionId: target,
            mode: 'queue',
            content: [{ type: 'text', text: claimMessage(input, { randomId }).content[0].text }],
          }, new AbortController().signal)
        } catch (error) {
          // The session exists, so the caller can audit it even though the
          // message that should have started it failed.
          return { ok: false, error: 'prompt-failed', sessionId: target, detail: String(error?.code ?? 'unknown') }
        }
        return { ok: true, sessionId: target }
      }
      const options = { sessionId, meta: { cwd: repo.path } }
      const agentOptions = getAgentOptions()
      if (agentOptions !== null && agentOptions !== undefined) options.agentOptions = agentOptions
      const agent = (await agents.create(options))?.agent
      if (agent === undefined || agent === null || typeof agent.followup !== 'function') {
        return { ok: false, error: 'agent-unavailable', sessionId }
      }
      agent.followup(claimMessage(input, { randomId }))
      return { ok: true, sessionId }
    } catch (error) {
      logger.warn?.(`task-dashboard: task watch claim failed (${error?.code ?? 'unknown'})`)
      return { ok: false, error: 'create-failed' }
    }
  }

  return { start, promptFor }
}
