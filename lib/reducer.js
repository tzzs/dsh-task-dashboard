/**
 * Pure session-event reducer and TaskSnapshot projection.
 *
 * The reducer owns facts, never presentation copy: it answers what happened to
 * one session and when. `buildSnapshot` folds those facts and the separately
 * owned summary state into the wire shape. Both functions are deterministic
 * for a given clock.
 */

import { EVENT, LIMITS, STATES, STATE_ORDER } from './constants.js'
import { cleanText, truncateCodePoints } from './redact.js'

const FAILED_TURN_REASONS = new Set(['error', 'blocked', 'max-tokens', 'interrupted'])
const ACTIVE_JOB_STATUSES = new Set(['running', 'stopping'])
const VALID_JOB_STATUSES = new Set(['running', 'stopping', 'completed', 'killed', 'failed'])
const VALID_SUMMARY_STATUSES = new Set(['idle', 'queued', 'generating', 'ready', 'failed'])

/** Create empty facts for one session header. */
export function createSessionFacts(header = {}, options = {}) {
  const createdAt = Number.isFinite(header?.createdAt) ? header.createdAt : 0
  return {
    sessionId: String(header?.id ?? ''),
    title: '',
    projectPath: typeof header?.cwd === 'string' ? header.cwd : '',
    agentId: typeof header?.agentPreset === 'string' && header.agentPreset.length > 0
      ? header.agentPreset
      : 'default',
    startedAt: createdAt,
    lastActiveAt: createdAt,
    lastEventSeq: -1,
    activeTurn: false,
    turn: null,
    step: null,
    pendingTools: [],
    lastTool: null,
    todos: [],
    jobs: {},
    lastTurnEnd: null,
    firstUserGoal: null,
    lastUserGoal: null,
    lastAssistant: null,
    lastError: null,
    recentEvents: [],
    modelRoute: null,
    historyIncomplete: options.historyIncomplete === true,
    historyUnavailable: options.historyUnavailable === true,
    archived: options.archived === true,
    live: options.live !== false,
    isSubagent: header?.origin === 'subagent',
  }
}

/** Extract the concatenated text blocks of one message payload. */
export function extractText(content) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block === null || typeof block !== 'object') continue
    if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

/** Turn raw tool arguments into a short, safe display string. */
export function summarizeToolArguments(raw) {
  if (typeof raw !== 'string' || raw.length === 0) return ''
  let value
  try {
    value = JSON.parse(raw)
  } catch {
    return cleanText(raw, LIMITS.toolArgumentChars, { oneLine: true })
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return cleanText(String(value), LIMITS.toolArgumentChars, { oneLine: true })
  }
  const candidates = [
    'description', 'command', 'path', 'file_path', 'filePath', 'query', 'url',
    'pattern', 'glob', 'prompt', 'message', 'label', 'name', 'sessionId', 'jobId',
  ]
  for (const key of candidates) {
    if (typeof value[key] === 'string' && value[key].length > 0) {
      return cleanText(value[key], LIMITS.toolArgumentChars, { oneLine: true })
    }
  }
  const compact = {}
  for (const [key, item] of Object.entries(value).slice(0, 8)) {
    if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
      compact[key] = item
    }
  }
  return cleanText(JSON.stringify(compact), LIMITS.toolArgumentChars, { oneLine: true })
}

/** Normalize and bound a whole-list todo snapshot. */
export function normalizeTodos(value) {
  if (!Array.isArray(value)) return []
  const todos = []
  for (const item of value.slice(0, LIMITS.maxTodos)) {
    if (item === null || typeof item !== 'object') continue
    const content = cleanText(item.content, 240, { oneLine: true })
    if (content.length === 0) continue
    const status = item.status === 'completed' || item.status === 'in_progress' ? item.status : 'pending'
    todos.push({ content, status })
  }
  return todos
}

function normalizeJobData(data) {
  const id = String(data?.jobId ?? '')
  if (id.length === 0) return null
  return {
    id,
    kind: cleanText(String(data.kind ?? 'job'), 40, { oneLine: true }) || 'job',
    label: cleanText(String(data.label ?? ''), 120, { oneLine: true }),
    status: VALID_JOB_STATUSES.has(data.status) ? data.status : 'running',
    settled: data.status === 'completed' || data.status === 'failed' || data.status === 'killed',
    startedAt: Number.isFinite(data.startedAt) ? data.startedAt : 0,
    finishedAt: Number.isFinite(data.finishedAt) ? data.finishedAt : null,
    detail: cleanText(typeof data.detail === 'string' ? data.detail : '', LIMITS.toolResultChars, { oneLine: true }),
    cause: typeof data.cause === 'string' ? data.cause : '',
    producerReported: data.producerReported === true,
  }
}

function appendRecent(facts, kind, text) {
  const cleaned = cleanText(text, LIMITS.toolResultChars, { oneLine: true })
  if (cleaned.length === 0) return facts.recentEvents
  const next = [...facts.recentEvents, { kind, text: cleaned, at: facts.lastActiveAt, seq: facts.lastEventSeq }]
  return next.slice(-LIMITS.maxRecentEvents)
}

function jobValues(jobs) {
  return Object.values(jobs).sort((left, right) => right.startedAt - left.startedAt)
}

function currentToolOf(facts) {
  const pending = facts.pendingTools
  if (pending.length === 0) return null
  return pending[pending.length - 1]
}

/**
 * Apply one committed session event. Older, duplicate, unknown, and plugin
 * events never regress state; a forward gap is recorded as incomplete history
 * because the reducer cannot invent the missing events.
 */
export function applyEvent(facts, event) {
  if (facts === null || typeof facts !== 'object') return facts
  if (event === null || typeof event !== 'object') return facts
  const seq = Number(event.seq)
  if (!Number.isFinite(seq) || seq < 0) return facts
  if (seq <= facts.lastEventSeq) return facts

  const time = Number.isFinite(event.time) ? event.time : facts.lastActiveAt
  const gap = facts.lastEventSeq >= 0 && seq > facts.lastEventSeq + 1
  const next = {
    ...facts,
    lastEventSeq: seq,
    lastActiveAt: Math.max(facts.lastActiveAt, time),
    historyIncomplete: facts.historyIncomplete || gap,
  }
  const data = event.data

  switch (event.type) {
    case EVENT.sessionTitle: {
      const title = cleanText(data?.title, LIMITS.titleChars, { oneLine: true })
      if (title.length > 0) next.title = title
      return next
    }
    case EVENT.requestHeader: {
      const config = data?.header?.config
      if (config !== null && typeof config === 'object'
        && typeof config.provider === 'string' && typeof config.model === 'string') {
        next.modelRoute = { provider: config.provider, model: config.model }
      }
      return next
    }
    case EVENT.userMessage: {
      const message = data
      if (message?.source?.kind === 'user') {
        const text = cleanText(extractText(message.content), LIMITS.userGoalChars, { oneLine: true })
        if (text.length > 0) {
          if (next.firstUserGoal === null) next.firstUserGoal = text
          next.lastUserGoal = text
          next.recentEvents = appendRecent(next, 'user', text)
        }
      }
      return next
    }
    case EVENT.assistantMessage: {
      const text = cleanText(extractText(data?.message?.content), LIMITS.assistantChars, { oneLine: true })
      if (text.length > 0) {
        next.lastAssistant = text
        next.recentEvents = appendRecent(next, 'assistant', text)
      }
      return next
    }
    case EVENT.turnStart: {
      next.activeTurn = true
      next.turn = Number.isFinite(data?.turn) ? data.turn : (facts.turn ?? 0) + 1
      next.step = null
      next.pendingTools = []
      if (next.lastError?.kind === 'turn') next.lastError = null
      next.recentEvents = appendRecent(next, 'turn', `turn ${next.turn} started`)
      return next
    }
    case EVENT.turnEnd: {
      const reason = data?.reason !== null && typeof data?.reason === 'object' ? data.reason : { kind: 'completed' }
      const reasonKind = typeof reason.kind === 'string' ? reason.kind : 'completed'
      const causeKind = reasonKind === 'aborted' && typeof reason.reason?.kind === 'string'
        ? reason.reason.kind
        : null
      next.turn = Number.isFinite(data?.turn) ? data.turn : (facts.turn ?? 0)
      next.activeTurn = false
      next.pendingTools = []
      next.lastTurnEnd = {
        turn: next.turn,
        reasonKind,
        causeKind,
        errorCode: reasonKind === 'error' && typeof reason.error?.code === 'string'
          ? cleanText(reason.error.code, 80, { oneLine: true })
          : null,
        at: time,
        seq,
      }
      if (reasonKind === 'error' || reasonKind === 'blocked' || reasonKind === 'max-tokens') {
        next.lastError = { kind: 'turn', code: reasonKind, at: time }
      } else if (next.lastError?.kind === 'turn') {
        next.lastError = null
      }
      next.recentEvents = appendRecent(next, 'turn', `turn ${next.lastTurnEnd.turn} ended ${reasonKind}`)
      return next
    }
    case EVENT.stepStart:
    case EVENT.stepEnd: {
      if (Number.isFinite(data?.step)) next.step = data.step
      if (event.type === EVENT.stepStart) {
        next.recentEvents = appendRecent(next, 'step', `step ${data?.step ?? '?'} started`)
      }
      return next
    }
    case EVENT.toolCall: {
      const callId = String(data?.callId ?? '')
      const name = cleanText(String(data?.name ?? 'tool'), 80, { oneLine: true }) || 'tool'
      const pending = {
        callId,
        name,
        argumentsSummary: summarizeToolArguments(data?.arguments),
        startedAt: time,
      }
      next.pendingTools = [...facts.pendingTools.filter((tool) => tool.callId !== callId), pending].slice(-16)
      next.recentEvents = appendRecent(next, 'tool_call', `${name}${pending.argumentsSummary ? `: ${pending.argumentsSummary}` : ''}`)
      return next
    }
    case EVENT.toolResult: {
      const callId = String(data?.message?.toolCallId ?? '')
      const pending = facts.pendingTools.find((tool) => tool.callId === callId)
      const name = pending?.name ?? facts.lastTool?.name ?? 'tool'
      const ok = data?.message?.isError !== true
      const resultText = extractText(data?.message?.content)
      const reason = typeof data?.error?.reason === 'string' ? data.error.reason : ''
      const summary = cleanText(ok ? resultText : (reason || resultText || 'tool failed'), LIMITS.toolResultChars, { oneLine: true })
      next.pendingTools = facts.pendingTools.filter((tool) => tool.callId !== callId)
      next.lastTool = {
        name,
        callId,
        ok,
        summary,
        finishedAt: time,
        errorCode: !ok && typeof data?.error?.code === 'string'
          ? cleanText(data.error.code, 80, { oneLine: true })
          : null,
      }
      if (!ok) next.lastError = { kind: 'tool', code: 'TOOL_ERROR', at: time }
      else if (next.lastError?.kind === 'tool') next.lastError = null
      next.recentEvents = appendRecent(next, 'tool_result', `${name} ${ok ? 'completed' : 'failed'}${summary ? `: ${summary}` : ''}`)
      return next
    }
    case EVENT.todoWrite: {
      next.todos = normalizeTodos(data?.todos)
      next.recentEvents = appendRecent(next, 'todos', `todos ${next.todos.filter((todo) => todo.status === 'completed').length}/${next.todos.length}`)
      return next
    }
    case EVENT.jobRegistered: {
      const job = normalizeJobData(data)
      if (job !== null) {
        next.jobs = { ...facts.jobs, [job.id]: job }
        next.recentEvents = appendRecent(next, 'job', `${job.kind} job started${job.label ? `: ${job.label}` : ''}`)
      }
      return next
    }
    case EVENT.jobSettled: {
      const job = normalizeJobData(data)
      if (job !== null) {
        next.jobs = { ...facts.jobs, [job.id]: job }
        next.recentEvents = appendRecent(next, 'job', `${job.kind} job ${job.status}${job.detail ? `: ${job.detail}` : ''}`)
        if (job.status === 'failed') next.lastError = { kind: 'job', code: 'JOB_FAILED', at: time }
        else if (next.lastError?.kind === 'job') next.lastError = null
      }
      return next
    }
    default:
      return next
  }
}

/** Classify one event for the summary scheduler. */
export function classifyEvent(event) {
  const type = event?.type
  switch (type) {
    case EVENT.turnStart:
    case EVENT.turnEnd:
    case EVENT.jobRegistered:
    case EVENT.jobSettled:
      return { relevant: true, important: true }
    case EVENT.todoWrite:
      return { relevant: true, important: true }
    case EVENT.toolResult:
      return { relevant: true, important: event?.data?.message?.isError === true }
    case EVENT.toolCall:
    case EVENT.stepStart:
    case EVENT.stepEnd:
    case EVENT.assistantMessage:
    case EVENT.userMessage:
      return { relevant: true, important: false }
    default:
      return { relevant: false, important: false }
  }
}

function todoCounts(todos) {
  let completed = 0
  let inProgress = 0
  for (const todo of todos) {
    if (todo.status === 'completed') completed += 1
    else if (todo.status === 'in_progress') inProgress += 1
  }
  return { completed, inProgress, total: todos.length, pending: todos.length - completed - inProgress }
}

function latestJobSettled(jobs) {
  let latest = null
  for (const job of jobs) {
    if (!job.settled) continue
    if (latest === null || (job.finishedAt ?? 0) > (latest.finishedAt ?? 0)) latest = job
  }
  return latest
}

function fallbackTitle(facts) {
  if (facts.title.length > 0) return facts.title
  // The first user message is the session's own readable name when no title
  // was generated. The last goal stays as a fallback for a log whose earliest
  // message is no longer present.
  if (typeof facts.firstUserGoal === 'string' && facts.firstUserGoal.length > 0) {
    return cleanText(facts.firstUserGoal, 80, { oneLine: true })
  }
  if (typeof facts.lastUserGoal === 'string' && facts.lastUserGoal.length > 0) {
    return cleanText(facts.lastUserGoal, 80, { oneLine: true })
  }
  const suffix = facts.sessionId.replace(/^session-/, '').slice(0, 8)
  return suffix.length > 0 ? `Session ${suffix}` : 'Untitled session'
}

function deterministicSummary(facts, runningJobs, todoStats) {
  const action = currentToolOf(facts)
  let text
  if (action !== null) {
    text = `tool ${action.name} running${action.argumentsSummary ? `: ${action.argumentsSummary}` : ''}`
  } else if (facts.lastTool !== null) {
    text = `tool ${facts.lastTool.name} ${facts.lastTool.ok ? 'completed' : 'failed'}${facts.lastTool.summary ? `: ${facts.lastTool.summary}` : ''}`
  } else if (facts.lastTurnEnd !== null) {
    text = `turn ${facts.lastTurnEnd.turn} ${facts.lastTurnEnd.reasonKind}`
  } else if (facts.lastAssistant !== null) {
    text = 'assistant replied'
  } else if (facts.lastUserGoal !== null) {
    text = `goal: ${facts.lastUserGoal}`
  } else {
    text = 'session created'
  }
  const suffix = []
  if (todoStats.total > 0) suffix.push(`todos ${todoStats.completed}/${todoStats.total}`)
  if (runningJobs.length > 0) suffix.push(`${runningJobs.length} job${runningJobs.length === 1 ? '' : 's'} running`)
  if (suffix.length > 0) text += ` · ${suffix.join(' · ')}`
  return cleanText(text, LIMITS.toolResultChars, { oneLine: true })
}

/** Build the wire TaskSnapshot from facts plus the separately owned summary state. */
export function buildSnapshot(facts, summaryState = {}, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now()
  const staleMs = Number.isFinite(options.staleMs) ? options.staleMs : LIMITS.staleMs
  const jobs = jobValues(facts.jobs).slice(0, LIMITS.maxJobs)
  const runningJobs = jobs.filter((job) => ACTIVE_JOB_STATUSES.has(job.status))
  const todoStats = todoCounts(facts.todos)
  const latestTurnEnd = facts.lastTurnEnd !== null && facts.lastTurnEnd.turn === facts.turn
    ? facts.lastTurnEnd
    : null
  const failedTurn = latestTurnEnd !== null && FAILED_TURN_REASONS.has(latestTurnEnd.reasonKind)
  const cancelledTurn = latestTurnEnd !== null && latestTurnEnd.reasonKind === 'aborted'
  const forkedTurn = latestTurnEnd !== null && latestTurnEnd.reasonKind === 'forked'
  const settledJob = latestJobSettled(jobs)
  const failedJob = settledJob !== null && settledJob.status === 'failed'
  const lastToolFailed = facts.lastTool !== null
    && facts.lastTool.ok === false
    && facts.activeTurn !== true
    && (latestTurnEnd === null || facts.lastTool.finishedAt >= latestTurnEnd.at)

  let state
  let stateReason
  if (facts.archived === true) {
    state = STATES.ended
    stateReason = { code: 'archived' }
  } else if (facts.historyUnavailable === true) {
    state = STATES.attention
    stateReason = { code: 'history_unavailable' }
  } else if (failedTurn) {
    state = STATES.attention
    stateReason = {
      code: `turn_${latestTurnEnd.reasonKind.replace(/-/g, '_')}`,
      turn: latestTurnEnd.turn,
    }
  } else if (failedJob) {
    state = STATES.attention
    stateReason = { code: 'job_failed', jobId: settledJob.id, jobLabel: settledJob.label }
  } else if (lastToolFailed) {
    state = STATES.attention
    stateReason = { code: 'tool_failed', tool: facts.lastTool.name }
  } else if (facts.activeTurn === true || facts.pendingTools.length > 0) {
    state = STATES.running
    const current = currentToolOf(facts)
    stateReason = current === null
      ? { code: 'turn_running', turn: facts.turn }
      : { code: 'tool_running', tool: current.name, turn: facts.turn }
  } else if (runningJobs.length > 0) {
    state = STATES.background
    stateReason = { code: 'jobs_running', count: runningJobs.length }
  } else if (cancelledTurn) {
    state = STATES.ended
    stateReason = { code: 'turn_cancelled', turn: latestTurnEnd.turn }
  } else if (forkedTurn) {
    state = STATES.ended
    stateReason = { code: 'session_forked', turn: latestTurnEnd.turn }
  } else if (facts.turn !== null && facts.turn > 0) {
    state = STATES.continuable
    stateReason = { code: 'turn_completed', turn: facts.turn }
  } else {
    state = STATES.continuable
    stateReason = { code: 'empty' }
  }

  const summary = summaryState?.current ?? null
  const requestedStatus = summaryState?.status
  const summaryStatus = VALID_SUMMARY_STATUSES.has(requestedStatus)
    ? (requestedStatus === 'ready' && summary === null ? 'idle' : requestedStatus)
    : (summary === null ? 'idle' : 'ready')

  return {
    sessionId: facts.sessionId,
    title: fallbackTitle(facts),
    projectPath: facts.projectPath,
    agentId: facts.agentId,
    state,
    stateReason,
    startedAt: facts.startedAt,
    lastActiveAt: facts.lastActiveAt,
    activeTurn: facts.activeTurn,
    turn: facts.turn,
    step: facts.step,
    currentTool: currentToolOf(facts),
    lastTool: facts.lastTool,
    todos: facts.todos,
    jobs,
    deterministicSummary: deterministicSummary(facts, runningJobs, todoStats),
    semanticSummary: summary,
    summaryStatus,
    freshness: {
      lastEventSeq: facts.lastEventSeq,
      historyIncomplete: facts.historyIncomplete === true || facts.historyUnavailable === true,
      stale: now - facts.lastActiveAt > staleMs,
    },
    live: facts.live !== false,
  }
}

/** The board order and the state vocabulary, exported for tests and the client contract. */
export { STATE_ORDER }
