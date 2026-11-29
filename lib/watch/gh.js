/**
 * The only place the plugin runs `gh`. Every call is bounded, argument-safe,
 * and mapped to a stable error code; stderr never reaches a client. Tests
 * inject `exec` so no case touches a real GitHub or a real CLI.
 */

import { execFile } from 'node:child_process'
import { LIMITS } from '../constants.js'
import { cleanText } from '../redact.js'
import { classifyGhError, parseGhJson } from './parse.js'

export const ISSUE_FIELDS = Object.freeze([
  'number', 'title', 'state', 'author', 'labels', 'assignees',
  'createdAt', 'updatedAt', 'url',
].join(','))

export const PR_FIELDS = Object.freeze([
  'number', 'title', 'state', 'isDraft', 'author', 'labels', 'assignees',
  'reviewRequests', 'reviews', 'statusCheckRollup', 'mergeable', 'mergeStateStatus',
  'closingIssuesReferences', 'body', 'createdAt', 'updatedAt', 'url',
].join(','))

export class GhError extends Error {
  constructor(code, detail = '') {
    super(`gh failed: ${code}`)
    this.name = 'GhError'
    this.code = code
    // Kept for the Host log only; routes never send it to the browser.
    this.detail = detail
  }
}

const DEFAULT_EXEC = execFile

/**
 * @param options.exec - execFile-compatible function (injected in tests).
 * @param options.ghPath - executable name or absolute path.
 * @param options.timeoutMs - per-invocation timeout.
 * @param options.maxBuffer - stdout cap; check rollups are the largest payload.
 */
export function createGhRunner({
  exec = DEFAULT_EXEC,
  ghPath = 'gh',
  timeoutMs = LIMITS.watchGhTimeoutMs,
  maxBuffer = 16 * 1024 * 1024,
  env = process.env,
  minIntervalMs = LIMITS.watchGhSpacingMs,
  now = Date.now,
  wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) }),
} = {}) {
  let queue = Promise.resolve()
  let lastCall = 0

  function run(args) {
    const task = queue.then(async () => {
      const gap = minIntervalMs - (now() - lastCall)
      if (gap > 0) await wait(gap)
      lastCall = now()
      return invoke(args)
    })
    queue = task.then(() => undefined, () => undefined)
    return task
  }

  function invoke(args) {
    return new Promise((resolve, reject) => {
      let settled = false
      const finish = (fn, value) => {
        if (settled) return
        settled = true
        fn(value)
      }
      try {
        exec(ghPath, args, {
          timeout: timeoutMs,
          maxBuffer,
          windowsHide: true,
          env,
        }, (error, stdout, stderr) => {
          if (error !== null && error !== undefined) {
            const detail = cleanText(String(stderr ?? ''), 500, { oneLine: true })
            finish(reject, new GhError(classifyGhError(error), detail))
            return
          }
          finish(resolve, String(stdout ?? ''))
        })
      } catch (error) {
        finish(reject, new GhError(classifyGhError(error), cleanText(String(error?.message ?? ''), 500, { oneLine: true })))
      }
    })
  }

  async function viewer() {
    try {
      const text = await run(['api', 'user', '--jq', '.login'])
      const login = text.trim()
      return { ok: true, login: login.length > 0 && login.length <= 80 ? login : '', error: null }
    } catch (error) {
      return { ok: false, login: '', error: error?.code ?? 'gh-failed' }
    }
  }

  async function listIssues(repo) {
    const text = await run([
      'issue', 'list',
      '--repo', `${repo.owner}/${repo.name}`,
      '--state', 'all',
      '--limit', String(LIMITS.watchMaxIssues),
      '--json', ISSUE_FIELDS,
    ])
    return parseGhJson(text)
  }

  async function listPullRequests(repo) {
    const text = await run([
      'pr', 'list',
      '--repo', `${repo.owner}/${repo.name}`,
      '--state', 'all',
      '--limit', String(LIMITS.watchMaxPrs),
      '--json', PR_FIELDS,
    ])
    return parseGhJson(text)
  }

  /** Verify that the GitHub repository exists and is visible to gh. */
  async function checkRepo(repo) {
    const text = await run([
      'api', `repos/${repo.owner}/${repo.name}`, '--jq', '.full_name',
    ])
    return { ok: true, fullName: text.trim() }
  }

  async function fetchRepo(repo) {
    // Sequential on purpose: parallel gh calls trip GitHub's secondary limits.
    const issues = await listIssues(repo)
    const prs = await listPullRequests(repo)
    return { issues, prs }
  }

  /** Remaining GraphQL points and their reset time, read over REST. */
  async function quota() {
    try {
      const text = await run(['api', 'rate_limit', '--jq', '.resources.graphql.remaining + " " + (.resources.graphql.reset|tostring)'])
      const [remaining, reset] = text.trim().split(/\s+/)
      const points = Number(remaining)
      const at = Number(reset)
      if (!Number.isFinite(points) || !Number.isFinite(at)) return null
      return { remaining: points, reset: at * 1000 }
    } catch {
      return null
    }
  }

  return { viewer, listIssues, listPullRequests, fetchRepo, checkRepo, quota }
}
