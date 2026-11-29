/**
 * Pure GitHub normalization for the Task Watch lists. gh CLI output is
 * untrusted: every string is redacted and bounded before it can reach the
 * cache, an HTTP payload, or a claim prompt. Nothing here calls gh or touches
 * the filesystem, so the mapping is cheap to test and reuse.
 */

import { LIMITS } from '../constants.js'
import { cleanText } from '../redact.js'

const CHECK_FAILURE = new Set([
  'FAILURE', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STALE', 'STARTUP_FAILURE', 'ERROR',
])
const CHECK_SUCCESS = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED'])

function text(value, maximum) {
  return cleanText(value, maximum, { oneLine: true })
}

function login(value) {
  return text(value, 80)
}

function validNumber(value) {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 && number <= 999999 ? number : null
}

function validUrl(value) {
  if (typeof value !== 'string' || value.length === 0) return ''
  const trimmed = value.trim()
  if (!/^https?:\/\//i.test(trimmed) || trimmed.length > 500) return ''
  return cleanText(trimmed, 500, { oneLine: true })
}

function parseTime(value) {
  if (typeof value !== 'string') return 0
  const time = Date.parse(value)
  return Number.isFinite(time) && time > 0 ? time : 0
}

function names(values, maximum, cap) {
  if (!Array.isArray(values)) return []
  const output = []
  for (const value of values) {
    const raw = typeof value === 'string' ? value : value?.name ?? value?.login
    const cleaned = text(raw, maximum)
    if (cleaned.length > 0 && !output.includes(cleaned)) output.push(cleaned)
    if (output.length >= cap) break
  }
  return output
}

/** Reduce a gh statusCheckRollup array to one displayable check summary. */
export function summarizeChecks(rollup) {
  const entries = Array.isArray(rollup) ? rollup : []
  let passing = 0
  let failing = 0
  let pending = 0
  let skipped = 0
  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object') continue
    const isCheckRun = entry.__typename === 'CheckRun' || typeof entry.status === 'string'
    const conclusion = typeof entry.conclusion === 'string' ? entry.conclusion.toUpperCase() : null
    const state = typeof entry.state === 'string' ? entry.state.toUpperCase() : null
    const status = typeof entry.status === 'string' ? entry.status.toUpperCase() : null
    if (isCheckRun) {
      if (status !== null && status !== 'COMPLETED') {
        pending += 1
      } else if (conclusion !== null && CHECK_FAILURE.has(conclusion)) {
        failing += 1
      } else if (conclusion === 'SKIPPED' || conclusion === 'NEUTRAL') {
        skipped += 1
        passing += 1
      } else if (conclusion !== null && CHECK_SUCCESS.has(conclusion)) {
        passing += 1
      } else {
        pending += 1
      }
      continue
    }
    if (state !== null && CHECK_FAILURE.has(state)) failing += 1
    else if (state === 'SUCCESS') passing += 1
    else pending += 1
  }
  const total = passing + failing + pending
  const status = total === 0 ? 'none' : failing > 0 ? 'failure' : pending > 0 ? 'pending' : 'success'
  return { status, total, passing, failing, pending, skipped }
}

const REVIEW_STATE = Object.freeze({
  APPROVED: 'approved',
  CHANGES_REQUESTED: 'changes_requested',
  COMMENTED: 'commented',
  DISMISSED: 'dismissed',
  PENDING: 'pending',
})

const REVIEWER_RANK = Object.freeze({
  changes_requested: 0,
  pending: 1,
  approved: 2,
  commented: 3,
  dismissed: 4,
})

/** Merge explicit review requests with each reviewer's latest submitted state. */
export function summarizeReviewers(raw, options = {}) {
  const author = login(options.author ?? raw?.author?.login)
  const byLogin = new Map()
  const reviews = Array.isArray(raw?.reviews) ? raw.reviews : []
  const submitted = reviews
    .filter((review) => review !== null && typeof review === 'object')
    .map((review) => ({
      login: login(review.author?.login),
      state: REVIEW_STATE[String(review.state ?? '').toUpperCase()] ?? 'commented',
      at: parseTime(review.submittedAt) || 0,
    }))
    .filter((review) => review.login.length > 0 && (author.length === 0 || review.login !== author))
    .sort((left, right) => left.at - right.at)
  for (const review of submitted) {
    const previous = byLogin.get(review.login)
    // A change request stands until a later approval or dismissal clears it;
    // a later comment does not silently restore merge readiness.
    if (previous?.state === 'changes_requested'
      && review.state !== 'approved' && review.state !== 'dismissed') {
      continue
    }
    byLogin.set(review.login, { login: review.login, state: review.state, at: review.at })
  }
  const requests = Array.isArray(raw?.reviewRequests) ? raw.reviewRequests : []
  for (const request of requests) {
    const who = login(typeof request === 'string' ? request : request?.login)
    if (who.length === 0 || (author.length > 0 && who === author) || byLogin.has(who)) continue
    byLogin.set(who, { login: who, state: 'pending', at: 0 })
  }
  return [...byLogin.values()]
    .map(({ login: who, state }) => ({ login: who, state }))
    .sort((left, right) => (REVIEWER_RANK[left.state] ?? 9) - (REVIEWER_RANK[right.state] ?? 9)
      || left.login.localeCompare(right.login))
}

/** Map GitHub's two merge fields into one MERGE cell state. */
export function summarizeMerge(raw) {
  const mergeable = typeof raw?.mergeable === 'string' ? raw.mergeable.toUpperCase() : 'UNKNOWN'
  const mergeStateStatus = typeof raw?.mergeStateStatus === 'string' ? raw.mergeStateStatus.toUpperCase() : 'UNKNOWN'
  let state = 'unknown'
  if (raw?.isDraft === true || mergeStateStatus === 'DRAFT') state = 'draft'
  else if (mergeable === 'CONFLICTING' || mergeStateStatus === 'DIRTY') state = 'conflict'
  else if (mergeStateStatus === 'BEHIND') state = 'behind'
  else if (mergeStateStatus === 'BLOCKED') state = 'blocked'
  else if (mergeStateStatus === 'UNSTABLE') state = 'checks'
  else if (mergeable === 'MERGEABLE' && (mergeStateStatus === 'CLEAN' || mergeStateStatus === 'HAS_HOOKS')) state = 'ready'
  return { state, mergeable: mergeable.toLowerCase(), mergeStateStatus: mergeStateStatus.toLowerCase() }
}

/** Closing references, with a body fallback for bodies gh does not parse. */
export function linkedIssueNumbers(raw) {
  const output = new Set()
  const references = Array.isArray(raw?.closingIssuesReferences) ? raw.closingIssuesReferences : []
  for (const reference of references) {
    const number = validNumber(reference?.number)
    if (number !== null) output.add(number)
  }
  if (output.size === 0) {
    const body = typeof raw?.body === 'string' ? raw.body.slice(0, 20000) : ''
    for (const match of body.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)\b/gi)) {
      const number = validNumber(match[1])
      if (number !== null) output.add(number)
    }
  }
  return [...output].sort((left, right) => left - right)
}

/** Normalize one gh issue-list row. Returns null for a row without an identity. */
export function normalizeIssue(repoId, raw) {
  if (raw === null || typeof raw !== 'object') return null
  const number = validNumber(raw.number)
  if (number === null) return null
  const title = text(raw.title, LIMITS.watchTitleChars)
  return {
    id: `${repoId}#${number}`,
    repoId,
    number,
    title: title.length > 0 ? title : `#${number}`,
    state: String(raw.state ?? '').toUpperCase() === 'CLOSED' ? 'closed' : 'open',
    author: login(raw.author?.login),
    labels: names(raw.labels, LIMITS.watchLabelChars, 12),
    assignees: names(raw.assignees, 80, 10),
    createdAt: parseTime(raw.createdAt),
    updatedAt: parseTime(raw.updatedAt),
    url: validUrl(raw.url),
  }
}

/** Normalize one gh PR-list row, including checks, reviewers, and merge state. */
export function normalizePr(repoId, raw) {
  if (raw === null || typeof raw !== 'object') return null
  const number = validNumber(raw.number)
  if (number === null) return null
  const title = text(raw.title, LIMITS.watchTitleChars)
  const state = raw.mergedAt !== null && raw.mergedAt !== undefined
    ? 'merged'
    : String(raw.state ?? '').toUpperCase() === 'MERGED' ? 'merged'
      : String(raw.state ?? '').toUpperCase() === 'CLOSED' ? 'closed' : 'open'
  const author = login(raw.author?.login)
  return {
    id: `${repoId}#${number}`,
    repoId,
    number,
    title: title.length > 0 ? title : `#${number}`,
    state,
    isDraft: raw.isDraft === true,
    author,
    labels: names(raw.labels, LIMITS.watchLabelChars, 12),
    assignees: names(raw.assignees, 80, 10),
    reviewers: summarizeReviewers(raw, { author }),
    checks: summarizeChecks(raw.statusCheckRollup),
    merge: summarizeMerge(raw),
    linkedIssues: linkedIssueNumbers(raw),
    createdAt: parseTime(raw.createdAt),
    updatedAt: parseTime(raw.updatedAt),
    url: validUrl(raw.url),
  }
}

function orderedUnique(list) {
  const byNumber = new Map()
  for (const item of list) {
    if (item !== null && item !== undefined) byNumber.set(item.number, item)
  }
  return [...byNumber.values()].sort((left, right) => right.updatedAt - left.updatedAt)
}

/** Normalize, dedupe, and bound an issue list. */
export function normalizeIssues(repoId, rows, maximum = LIMITS.watchMaxIssues) {
  const list = Array.isArray(rows) ? rows.map((row) => normalizeIssue(repoId, row)) : []
  return orderedUnique(list).slice(0, maximum)
}

/** Normalize, dedupe, and bound a PR list. */
export function normalizePrs(repoId, rows, maximum = LIMITS.watchMaxPrs) {
  const list = Array.isArray(rows) ? rows.map((row) => normalizePr(repoId, row)) : []
  return orderedUnique(list).slice(0, maximum)
}

/**
 * Classify a failed gh invocation without keeping its stderr. The UI needs one
 * stable code per failure so it can label the source and retry that repo alone.
 */
export function classifyGhError(error) {
  if (error === null || error === undefined) return 'gh-failed'
  if (error.code === 'ENOENT' || error.name === 'ENOENT') return 'gh-not-found'
  if (error.killed === true || error.name === 'AbortError' || error.code === 'ETIMEDOUT') return 'timeout'
  const detail = `${error.stderr ?? ''} ${error.message ?? ''}`.toLowerCase()
  // Rate limiting must win over the 403 it usually arrives with.
  if (detail.includes('rate limit')) return 'rate-limited'
  if (detail.includes('could not resolve') || detail.includes('notfound')
    || detail.includes('not found') || detail.includes('http 404')) return 'repo-not-found'
  if (detail.includes('resource not accessible') || detail.includes('forbidden')
    || detail.includes('http 403') || detail.includes('no permission')
    || (detail.includes('permission') && !detail.includes('not logged in'))) return 'gh-permission'
  if (detail.includes('not logged in') || detail.includes('bad credentials')
    || detail.includes('http 401') || detail.includes('authentication')
    || detail.includes('gh auth login')) return 'gh-auth'
  return 'gh-failed'
}

/** Parse gh's JSON stdout; an empty body is an empty list. */
export function parseGhJson(text) {
  if (typeof text !== 'string' || text.trim().length === 0) return []
  const value = JSON.parse(text)
  if (!Array.isArray(value)) throw new Error('expected an array')
  return value
}
