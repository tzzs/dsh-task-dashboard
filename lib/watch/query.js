/**
 * Task Watch search grammar and structured filters. The grammar is a small
 * GitHub-like subset: entity, state, draft, author, label, assignee, review,
 * and free text. It is intentionally partial and never guesses: an unknown
 * qualifier becomes free text, while a recognized qualifier must match.
 *
 * The client carries a matching implementation for instant filtering; these
 * pure functions are what the Host and the unit tests pin down.
 */

/** Split on whitespace while keeping quoted values together. */
export function tokenize(text) {
  const input = typeof text === 'string' ? text : ''
  const tokens = []
  let current = ''
  let quote = null
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]
    if (quote !== null) {
      if (char === quote) quote = null
      else current += char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (/\s/.test(char)) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }
    current += char
  }
  if (current.length > 0) tokens.push(current)
  return tokens
}

function normalizeViewer(viewer) {
  if (typeof viewer === 'string') return viewer.toLowerCase()
  if (viewer !== null && typeof viewer === 'object' && typeof viewer.login === 'string') return viewer.login.toLowerCase()
  return ''
}

function resolveLogin(value, viewer) {
  const raw = value.trim()
  if (raw.length === 0) return ''
  if (raw.toLowerCase() === '@me') return normalizeViewer(viewer)
  return raw.toLowerCase()
}

/**
 * Parse the query box. A recognized `is:` atom can select the list type, so
 * `is:pr is:open` works from either tab; `is:issue` is the explicit inverse.
 */
export function parseWatchQuery(text, options = {}) {
  const viewer = options.viewer
  const parsed = {
    raw: typeof text === 'string' ? text : '',
    type: null,
    state: null,
    draft: null,
    author: [],
    label: [],
    assignee: [],
    review: [],
    text: [],
  }
  for (const token of tokenize(parsed.raw)) {
    const lower = token.toLowerCase()
    if (lower === 'is:issue') {
      parsed.type = 'issue'
      continue
    }
    if (lower === 'is:pr') {
      parsed.type = 'pr'
      continue
    }
    if (lower === 'is:open') {
      parsed.state = 'open'
      continue
    }
    if (lower === 'is:closed') {
      parsed.state = 'closed'
      continue
    }
    if (lower === 'is:merged') {
      parsed.state = 'merged'
      parsed.type = parsed.type ?? 'pr'
      continue
    }
    if (lower === 'is:draft') {
      parsed.draft = true
      parsed.type = parsed.type ?? 'pr'
      continue
    }
    const separator = token.indexOf(':')
    if (separator > 0) {
      const key = lower.slice(0, separator)
      const value = token.slice(separator + 1)
      if (key === 'author' || key === 'label' || key === 'assignee' || key === 'review') {
        const resolved = key === 'author' || key === 'assignee' || key === 'review'
          ? resolveLogin(value, viewer)
          : value.trim().toLowerCase()
        if (resolved.length > 0) {
          parsed[key].push(resolved)
          if (key === 'review') parsed.type = parsed.type ?? 'pr'
        }
        continue
      }
    }
    if (token.length > 0) parsed.text.push(lower)
  }
  return parsed
}

function haystack(item) {
  return [
    item.title,
    `#${item.number}`,
    String(item.number),
    item.author,
    item.repoId,
    ...(Array.isArray(item.labels) ? item.labels : []),
    ...(Array.isArray(item.assignees) ? item.assignees : []),
  ].filter((value) => typeof value === 'string' && value.length > 0).join('\n').toLowerCase()
}

function sameList(values, wanted) {
  if (wanted.length === 0) return true
  const list = Array.isArray(values) ? values.map((value) => String(value).toLowerCase()) : []
  return wanted.every((value) => list.includes(value))
}

function textMatches(item, parsed) {
  if (parsed.text.length === 0) return true
  const hay = haystack(item)
  return parsed.text.every((needle) => hay.includes(needle))
}

/** Match one normalized issue against the parsed query. */
export function matchesIssueQuery(issue, parsed) {
  if (parsed.type === 'pr') return false
  if (parsed.state !== null && issue.state !== parsed.state) return false
  if (parsed.draft === true) return false
  if (!sameList([issue.author], parsed.author)) return false
  if (!sameList(issue.labels, parsed.label)) return false
  if (!sameList(issue.assignees, parsed.assignee)) return false
  if (parsed.review.length > 0) return false
  return textMatches(issue, parsed)
}

/** Match one normalized PR against the parsed query. */
export function matchesPrQuery(pr, parsed) {
  if (parsed.type === 'issue') return false
  if (parsed.state !== null && pr.state !== parsed.state) return false
  if (parsed.draft === true && pr.isDraft !== true) return false
  if (!sameList([pr.author], parsed.author)) return false
  if (!sameList(pr.labels, parsed.label)) return false
  if (!sameList(pr.assignees, parsed.assignee)) return false
  if (parsed.review.length > 0) {
    const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers.map((entry) => String(entry.login).toLowerCase()) : []
    if (!parsed.review.every((who) => reviewers.includes(who))) return false
  }
  return textMatches(pr, parsed)
}

function fieldMatches(value, needle) {
  const wanted = String(needle ?? '').trim().toLowerCase()
  if (wanted.length === 0) return true
  return String(value ?? '').toLowerCase().includes(wanted)
}

function listFieldMatches(values, needle) {
  const wanted = String(needle ?? '').trim().toLowerCase()
  if (wanted.length === 0) return true
  return (Array.isArray(values) ? values : []).some((value) => String(value).toLowerCase().includes(wanted))
}

const DEFAULT_ISSUE_FILTERS = Object.freeze({
  state: 'open', preset: 'none', author: '', label: '', assignee: '',
})

/**
 * Structured Issues filters, ANDed with the query box. `preset: 'assigned'`
 * narrows to the viewer; `preset: 'open'` narrows to open issues. An explicit
 * `Closed` or `Any` state still wins in the panel, so the preset is a shortcut.
 */
export function filterIssues(issues, options = {}) {
  const list = Array.isArray(issues) ? issues : []
  const filters = { ...DEFAULT_ISSUE_FILTERS, ...(options.filters ?? {}) }
  const parsed = options.parsed ?? parseWatchQuery(options.query ?? '', { viewer: options.viewer })
  const viewer = normalizeViewer(options.viewer)
  return list.filter((issue) => {
    if (filters.state === 'open' && issue.state !== 'open') return false
    if (filters.state === 'closed' && issue.state !== 'closed') return false
    if (filters.preset === 'open' && issue.state !== 'open') return false
    if (filters.preset === 'assigned') {
      if (viewer.length === 0) return false
      if (issue.state !== 'open') return false
      if (!sameList(issue.assignees, [viewer])) return false
    }
    if (!fieldMatches(issue.author, filters.author)) return false
    if (!listFieldMatches(issue.labels, filters.label)) return false
    if (!listFieldMatches(issue.assignees, filters.assignee)) return false
    return matchesIssueQuery(issue, parsed)
  })
}

const DEFAULT_PR_FILTERS = Object.freeze({
  status: 'open', show: 'everyone', draftOnly: false,
  author: '', label: '', review: '', assignee: '',
})

/**
 * Structured PR filters. `show` is Everyone, Review requested from me, or
 * Authored by me; the toolbar exposes it as a select with Everyone default.
 */
export function filterPrs(prs, options = {}) {
  const list = Array.isArray(prs) ? prs : []
  const filters = { ...DEFAULT_PR_FILTERS, ...(options.filters ?? {}) }
  const parsed = options.parsed ?? parseWatchQuery(options.query ?? '', { viewer: options.viewer })
  const viewer = normalizeViewer(options.viewer)
  return list.filter((pr) => {
    if (filters.status !== 'all' && pr.state !== filters.status) return false
    if (filters.draftOnly === true && pr.isDraft !== true) return false
    if (filters.show === 'review') {
      if (viewer.length === 0) return false
      const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers : []
      if (!reviewers.some((entry) => String(entry.login).toLowerCase() === viewer && entry.state === 'pending')) return false
    }
    if (filters.show === 'authored') {
      if (viewer.length === 0) return false
      if (String(pr.author).toLowerCase() !== viewer) return false
    }
    if (!fieldMatches(pr.author, filters.author)) return false
    if (!listFieldMatches(pr.labels, filters.label)) return false
    if (filters.review.trim().length > 0) {
      const reviewers = Array.isArray(pr.reviewers) ? pr.reviewers : []
      if (!reviewers.some((entry) => String(entry.login).toLowerCase().includes(filters.review.toLowerCase()))) return false
    }
    if (!listFieldMatches(pr.assignees, filters.assignee)) return false
    return matchesPrQuery(pr, parsed)
  })
}

export const ISSUE_FILTER_DEFAULTS = DEFAULT_ISSUE_FILTERS
export const PR_FILTER_DEFAULTS = DEFAULT_PR_FILTERS
