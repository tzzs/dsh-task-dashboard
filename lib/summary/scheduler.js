/**
 * Per-session summary scheduling with one in-flight request, a dirty flag for
 * newer work, event batching, a post-run cooldown, failure backoff, and a
 * bounded global fan-out. All timers are owned here so plugin unload can cancel
 * them synchronously.
 */

import { LIMITS } from '../constants.js'

function noop() {}

function safeCall(fn, ...args) {
  try {
    return fn(...args)
  } catch {
    return undefined
  }
}

/**
 * @param options.summarize - async ({sessionId, snapshot, facts}, signal) => summary.
 * @param options.getSnapshot - current TaskSnapshot for a session.
 * @param options.getFacts - current reducer facts for a session.
 * @param options.onStatus - (sessionId, 'queued'|'generating'|'failed') => void.
 * @param options.onSummary - (sessionId, summary) => void; must mark the session ready.
 * @param options.onError - (sessionId, code) => void for logs/metrics.
 */
export function createSummaryScheduler({
  summarize,
  getSnapshot,
  getFacts,
  onStatus = noop,
  onSummary = noop,
  onError = noop,
  setTimeout: schedule = globalThis.setTimeout,
  clearTimeout: unschedule = globalThis.clearTimeout,
  now = Date.now,
  debounceMs = LIMITS.summaryDebounceMs,
  eventThreshold = LIMITS.summaryEventThreshold,
  minIntervalMs = LIMITS.summaryMinIntervalMs,
  failureBackoffMs = LIMITS.summaryFailureBackoffMs,
  maxConcurrent = LIMITS.summaryMaxConcurrent,
  timeoutMs = LIMITS.summaryTimeoutMs + 15000,
}) {
  const sessions = new Map()
  const queue = []
  let active = 0
  let disposed = false

  function entryFor(sessionId) {
    let entry = sessions.get(sessionId)
    if (entry === undefined) {
      entry = {
        id: sessionId,
        queued: false,
        running: false,
        dirty: false,
        cancelled: false,
        timer: null,
        count: 0,
        controller: null,
        status: 'idle',
        nextAllowedAt: 0,
      }
      sessions.set(sessionId, entry)
    }
    return entry
  }

  function clearTimer(entry) {
    if (entry.timer !== null) {
      unschedule(entry.timer)
      entry.timer = null
    }
  }

  function setStatus(entry, status) {
    entry.status = status
    safeCall(onStatus, entry.id, status)
  }

  /** Hold an automatic pass until its cooldown expires; manual retries bypass this. */
  function armCooldown(entry) {
    if (disposed || entry.running || entry.queued || entry.timer !== null) return
    const delay = Math.max(0, entry.nextAllowedAt - now())
    if (delay === 0) {
      if (entry.dirty) request(entry.id)
      return
    }
    entry.timer = schedule(() => {
      entry.timer = null
      if (disposed) return
      if (now() < entry.nextAllowedAt) {
        armCooldown(entry)
        return
      }
      if (entry.dirty) request(entry.id)
    }, delay)
    entry.timer?.unref?.()
  }

  function request(sessionId, options = {}) {
    if (disposed) return 'idle'
    const entry = entryFor(sessionId)
    if (entry.running) {
      entry.dirty = true
      return 'generating'
    }
    if (entry.queued) {
      entry.dirty = true
      return 'queued'
    }
    if (options.manual !== true && now() < entry.nextAllowedAt) {
      entry.dirty = true
      armCooldown(entry)
      return entry.status
    }
    clearTimer(entry)
    entry.count = 0
    entry.cancelled = false
    entry.queued = true
    entry.dirty = false
    queue.push(sessionId)
    setStatus(entry, 'queued')
    Promise.resolve().then(drain)
    return 'queued'
  }

  function flushOrdinary(entry) {
    if (entry.running || entry.queued) {
      entry.dirty = true
      return
    }
    request(entry.id)
  }

  function note(sessionId, classification = {}) {
    if (disposed || classification.relevant !== true) return
    const entry = entryFor(sessionId)
    if (classification.important === true) {
      request(sessionId)
      return
    }
    entry.count += 1
    if (entry.count >= eventThreshold) {
      entry.count = 0
      clearTimer(entry)
      flushOrdinary(entry)
      return
    }
    if (entry.timer === null) {
      entry.timer = schedule(() => {
        entry.timer = null
        if (entry.count > 0) {
          entry.count = 0
          flushOrdinary(entry)
        }
      }, debounceMs)
      entry.timer?.unref?.()
    }
  }

  function drain() {
    if (disposed) return
    while (active < maxConcurrent && queue.length > 0) {
      const sessionId = queue.shift()
      const entry = sessions.get(sessionId)
      if (entry === undefined || !entry.queued || entry.cancelled) continue
      entry.queued = false
      entry.running = true
      entry.dirty = false
      active += 1
      clearTimer(entry)
      setStatus(entry, 'generating')
      void run(entry)
    }
  }

  async function run(entry) {
    const controller = new AbortController()
    entry.controller = controller
    const deadline = schedule(() => controller.abort(
      Object.assign(new Error('summary deadline'), { code: 'timeout' }),
    ), timeoutMs)
    deadline?.unref?.()
    try {
      const snapshot = getSnapshot?.(entry.id)
      const facts = getFacts?.(entry.id)
      const work = Promise.resolve().then(() => summarize({ sessionId: entry.id, snapshot, facts }, controller.signal))
      const aborted = new Promise((_, reject) => {
        if (controller.signal.aborted) {
          reject(controller.signal.reason)
          return
        }
        controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true })
      })
      const summary = await Promise.race([work, aborted])
      if (disposed || entry.cancelled) return
      entry.status = 'ready'
      try {
        onSummary(entry.id, summary)
      } catch {
        entry.status = 'failed'
        setStatus(entry, 'failed')
      }
    } catch (error) {
      if (disposed || entry.cancelled) return
      entry.status = 'failed'
      safeCall(onError, entry.id, error?.code ?? 'unknown')
      setStatus(entry, 'failed')
    } finally {
      unschedule(deadline)
      entry.controller = null
      entry.running = false
      active -= 1
      entry.nextAllowedAt = now() + (entry.status === 'failed' ? failureBackoffMs : minIntervalMs)
      if (!disposed && !entry.cancelled && entry.dirty) {
        entry.dirty = false
        request(entry.id)
      }
      drain()
    }
  }

  function cancel(sessionId) {
    const entry = sessions.get(sessionId)
    if (entry === undefined) return
    const wasActive = entry.queued || entry.running
    entry.cancelled = true
    entry.queued = false
    entry.dirty = false
    clearTimer(entry)
    entry.controller?.abort(new Error('summary cancelled'))
    const index = queue.indexOf(sessionId)
    if (index >= 0) queue.splice(index, 1)
    if (wasActive && !disposed) {
      entry.status = 'failed'
      setStatus(entry, 'failed')
    }
    sessions.delete(sessionId)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const entry of sessions.values()) {
      clearTimer(entry)
      entry.cancelled = true
      entry.queued = false
      entry.dirty = false
      entry.controller?.abort(new Error('summary scheduler disposed'))
    }
    queue.length = 0
  }

  return {
    note,
    request,
    cancel,
    dispose,
    statusOf: (sessionId) => sessions.get(sessionId)?.status ?? 'idle',
    activeCount: () => active,
    queuedCount: () => queue.length,
  }
}
