/**
 * The task store owns one facts entry per visible session, the separate summary
 * state, and the wire snapshot. Event application is delegated to the pure
 * reducer; this module only decides lifecycle, merge, and delta publication.
 */

import { LIMITS, VERSION } from './constants.js'
import { applyEvent, buildSnapshot, classifyEvent, createSessionFacts, extractText } from './reducer.js'
import { sanitizeSummary } from './summary/parse.js'
import { cleanText } from './redact.js'

const SUMMARY_RECORD_TYPE = 'plugin:task-dashboard/summary'

function todoCounts(todos) {
  let completed = 0
  let inProgress = 0
  for (const todo of todos) {
    if (todo.status === 'completed') completed += 1
    else if (todo.status === 'in_progress') inProgress += 1
  }
  return { completed, inProgress }
}

function readSummaryRecord(event) {
  if (event?.type !== SUMMARY_RECORD_TYPE || event.ignorable !== true) return null
  const data = event.data
  if (data === null || typeof data !== 'object' || data.version !== 1) return null
  const current = sanitizeSummary(data.current)
  if (current === null) return null
  return { current, previous: sanitizeSummary(data.previous) }
}

function summaryPayload(entry) {
  return {
    type: 'summary',
    sessionId: entry.facts.sessionId,
    semanticSummary: entry.summary.current,
    summaryStatus: entry.summary.status,
  }
}

function taskWithoutSummary(task) {
  const { semanticSummary: _semanticSummary, summaryStatus: _summaryStatus, ...rest } = task
  return rest
}

/**
 * @param options.now - clock, injectable for tests.
 * @param options.staleMs - freshness threshold.
 * @param options.maxRestoreEvents - retained events per restored session.
 */
export function createTaskStore({
  now = Date.now,
  staleMs = LIMITS.staleMs,
  maxRestoreEvents = LIMITS.maxRestoreEvents,
  version = VERSION,
  isArchived = () => false,
} = {}) {
  const tasks = new Map()
  const summaries = new Map()
  const listeners = new Set()

  function summaryFor(sessionId) {
    let summary = summaries.get(sessionId)
    if (summary === undefined) {
      summary = { current: null, previous: null, status: 'idle' }
      summaries.set(sessionId, summary)
    }
    return summary
  }

  function derive(entry) {
    return buildSnapshot(entry.facts, entry.summary, { now: now(), staleMs })
  }

  function emit(event) {
    for (const listener of listeners) {
      try {
        listener(event)
      } catch {
        // One broken SSE consumer must not stop the others.
      }
    }
  }

  function publishTaskChange(entry, previous) {
    entry.lastSnapshot = derive(entry)
    if (previous === undefined || previous === null
      || previous.state !== entry.lastSnapshot.state
      || previous.title !== entry.lastSnapshot.title) {
      emit({ type: 'upsert', task: entry.lastSnapshot })
    } else {
      emit({ type: 'patch', sessionId: entry.facts.sessionId, patch: taskWithoutSummary(entry.lastSnapshot) })
    }
  }

  function buildEntry(header, events, options) {
    const sessionId = String(header?.id ?? '')
    const unavailable = options?.historyUnavailable === true
    let facts = createSessionFacts(header, {
      historyIncomplete: options?.historyIncomplete === true || unavailable,
      historyUnavailable: unavailable,
      archived: isArchived(sessionId) === true,
      live: options?.live === true,
    })
    let recorded = null
    let truncated = false
    if (!unavailable && Array.isArray(events) && events.length > 0) {
      const selected = events.length > maxRestoreEvents ? events.slice(-maxRestoreEvents) : events
      truncated = selected.length !== events.length
      if (truncated) {
        for (const event of events.slice(0, events.length - selected.length)) {
          if (event.type === 'session/title') {
            facts.title = cleanText(event.data?.title, LIMITS.titleChars, { oneLine: true })
          } else if (event.type === 'user/message' && event.data?.source?.kind === 'user') {
            const goal = cleanText(extractText(event.data.content), LIMITS.userGoalChars, { oneLine: true })
            if (goal.length > 0) {
              if (facts.firstUserGoal === null) facts.firstUserGoal = goal
              facts.lastUserGoal = goal
            }
          }
        }
      }
      for (const event of selected) {
        facts = applyEvent(facts, event)
        const record = readSummaryRecord(event)
        if (record !== null) recorded = record
      }
      if (facts.startedAt === 0) facts.startedAt = selected[0].time ?? 0
    }
    if (truncated) facts.historyIncomplete = true
    const persisted = summaries.get(sessionId)
    let summaryState = { current: null, previous: null, status: 'idle' }
    if (persisted !== undefined) summaryState = { ...persisted }
    if (recorded !== null) {
      const recordedAt = recorded.current.generatedAt
      const persistedAt = summaryState.current?.generatedAt ?? -1
      if (recordedAt >= persistedAt) {
        summaryState = { current: recorded.current, previous: recorded.previous, status: 'ready' }
      }
    }
    if (summaryState.current !== null && summaryState.status === 'idle') summaryState.status = 'ready'
    if (summaryState.status === 'queued' || summaryState.status === 'generating') summaryState.status = 'failed'
    summaries.set(sessionId, summaryState)
    return { facts, summary: summaryState, lastSnapshot: null }
  }

  function ingestLog(header, events, options = {}) {
    const sessionId = String(header?.id ?? '')
    if (sessionId.length === 0) return null
    if (header?.origin === 'subagent') return null
    const existing = tasks.get(sessionId)
    if (existing !== undefined && options.replace !== true && existing.facts.lastEventSeq >= 0) {
      return existing.lastSnapshot ?? derive(existing)
    }
    const entry = buildEntry(header, events, options)
    entry.lastSnapshot = derive(entry)
    tasks.set(sessionId, entry)
    emit({ type: 'upsert', task: entry.lastSnapshot })
    return entry.lastSnapshot
  }

  function ingestSession(session, options = {}) {
    if (session === null || session === undefined) return null
    const header = session.header ?? { id: session.id }
    if (header.origin === 'subagent') return null
    const existing = tasks.get(String(header.id))
    if (existing !== undefined && existing.facts.live === true && existing.facts.lastEventSeq >= 0) {
      return existing.lastSnapshot ?? derive(existing)
    }
    let events = []
    let unavailable = false
    let incomplete = false
    if (typeof session.snapshotEvents !== 'function') {
      unavailable = true
      incomplete = true
    } else {
      try {
        events = [...session.snapshotEvents()]
      } catch {
        unavailable = true
        incomplete = true
      }
    }
    return ingestLog(header, events, {
      live: true,
      historyIncomplete: options.historyIncomplete === true || incomplete,
      historyUnavailable: unavailable || options.historyUnavailable === true,
      replace: true,
    })
  }

  function handleEvent(session, event) {
    if (session === null || session === undefined || event === null || event === undefined) return null
    const header = session.header ?? { id: session.id }
    if (header.origin === 'subagent') return null
    const sessionId = String(session.id ?? header.id)
    let entry = tasks.get(sessionId)
    if (entry === undefined) {
      entry = buildEntry(header, [], { live: true })
      tasks.set(sessionId, entry)
    }
    const record = readSummaryRecord(event)
    const before = entry.lastSnapshot
    const beforeTodos = entry.facts.todos
    const nextFacts = applyEvent(entry.facts, event)
    if (nextFacts === entry.facts) return null
    entry.facts = nextFacts
    if (record !== null) {
      const previous = entry.summary.current
      const summary = {
        current: record.current,
        previous: record.previous ?? previous,
        status: 'ready',
      }
      summaries.set(sessionId, summary)
      entry.summary = summary
      publishTaskChange(entry, before)
      emit(summaryPayload(entry))
      return { relevant: false, important: false }
    }
    publishTaskChange(entry, before)

    const classification = classifyEvent(event)
    if (event.type === 'todo/write') {
      const left = todoCounts(beforeTodos)
      const right = todoCounts(nextFacts.todos)
      classification.important = left.completed !== right.completed || left.inProgress !== right.inProgress
    }
    return classification
  }

  function handleDisposed(session) {
    const sessionId = String(session?.id ?? '')
    const entry = tasks.get(sessionId)
    if (entry === undefined) return
    if (entry.facts.projectPath.length === 0 && entry.facts.lastEventSeq < 0) {
      remove(sessionId)
      return
    }
    const before = entry.lastSnapshot
    let facts = entry.facts
    if (facts.activeTurn === true || facts.pendingTools.length > 0) {
      const at = now()
      facts = {
        ...facts,
        activeTurn: false,
        turn: facts.turn ?? 0,
        pendingTools: [],
        lastTurnEnd: {
          turn: facts.turn ?? 0,
          reasonKind: 'interrupted',
          causeKind: 'disposed',
          errorCode: null,
          at,
          seq: facts.lastEventSeq,
        },
        lastError: { kind: 'turn', code: 'interrupted', at },
      }
    }
    entry.facts = { ...facts, live: false }
    publishTaskChange(entry, before)
  }

  function setArchived(sessionId, archived) {
    const entry = tasks.get(String(sessionId))
    if (entry === undefined) return
    if (entry.facts.archived === (archived === true)) return
    entry.facts = { ...entry.facts, archived: archived === true }
    publishTaskChange(entry, entry.lastSnapshot)
  }

  function needsFinalSummary(sessionId) {
    const entry = tasks.get(String(sessionId))
    if (entry === undefined || entry.facts.lastEventSeq < 0) return false
    const current = entry.summary.current
    return current === null || current.basedOnEventSeq < entry.facts.lastEventSeq
  }

  function setSummaryStatus(sessionId, status) {
    const entry = tasks.get(sessionId)
    if (entry === undefined) return
    if (entry.summary.status === status) return
    entry.summary = { ...entry.summary, status }
    summaries.set(sessionId, entry.summary)
    entry.lastSnapshot = derive(entry)
    emit(summaryPayload(entry))
  }

  function setSummary(sessionId, summaryValue) {
    const entry = tasks.get(sessionId)
    const clean = sanitizeSummary(summaryValue)
    if (entry === undefined || clean === null) return
    const previous = entry.summary.current
    entry.summary = { current: clean, previous, status: 'ready' }
    summaries.set(sessionId, entry.summary)
    entry.lastSnapshot = derive(entry)
    emit(summaryPayload(entry))
  }

  function seedSummaries(records) {
    if (records === undefined || records === null) return
    const iterable = records instanceof Map ? records.entries() : Object.entries(records)
    for (const [sessionId, record] of iterable) {
      if (record === null || typeof record !== 'object') continue
      const current = sanitizeSummary(record.current)
      if (current === null) continue
      const previous = sanitizeSummary(record.previous)
      summaries.set(String(sessionId), { current, previous, status: 'ready' })
      const entry = tasks.get(String(sessionId))
      if (entry !== undefined) {
        entry.summary = summaries.get(String(sessionId))
        entry.lastSnapshot = derive(entry)
        emit(summaryPayload(entry))
      }
    }
  }

  function getSnapshot(sessionId) {
    const entry = tasks.get(String(sessionId))
    if (entry === undefined) return undefined
    entry.lastSnapshot = derive(entry)
    return entry.lastSnapshot
  }

  function getFacts(sessionId) {
    return tasks.get(String(sessionId))?.facts
  }

  function getSummary(sessionId) {
    return summaries.get(String(sessionId)) ?? { current: null, previous: null, status: 'idle' }
  }

  function snapshot() {
    const values = [...tasks.values()]
      .map((entry) => {
        entry.lastSnapshot = derive(entry)
        return entry.lastSnapshot
      })
      .sort((left, right) => right.lastActiveAt - left.lastActiveAt)
    return { generatedAt: now(), version, tasks: values }
  }

  function remove(sessionId) {
    const key = String(sessionId)
    if (!tasks.delete(key)) return
    summaries.delete(key)
    emit({ type: 'remove', sessionId: key })
  }

  function clear() {
    tasks.clear()
    summaries.clear()
  }

  function on(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return {
    ingestSession,
    ingestLog,
    handleEvent,
    handleDisposed,
    setArchived,
    needsFinalSummary,
    setSummary,
    setSummaryStatus,
    seedSummaries,
    getSnapshot,
    getFacts,
    getSummary,
    snapshot,
    remove,
    clear,
    on,
    has: (sessionId) => tasks.has(String(sessionId)),
    count: () => tasks.size,
  }
}
