import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import vm from 'node:vm'

/** Monotonic session-event factory. */
export function eventFactory(start = 0, baseTime = 1_000) {
  let seq = start
  return (type, data, time) => {
    const current = seq
    seq += 1
    return { type, seq: current, time: time ?? baseTime + current * 10, data }
  }
}

export function header(id = 'session-alpha', extra = {}) {
  return {
    version: 4,
    id,
    createdAt: 1_000,
    cwd: 'E:\\workspaces\\demo',
    isSeeded: false,
    ...extra,
  }
}

export function userMessage(text, seq = 0) {
  return {
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: 'user' },
    id: `m-${seq}`,
  }
}

export function assistantMessage(text, seq = 0) {
  return {
    role: 'assistant',
    content: [{ type: 'text', text }],
    source: { kind: 'model', provider: 'fake', model: 'fake-model' },
    id: `a-${seq}`,
  }
}

export function toolResult(callId, text, isError = false, seq = 0) {
  return {
    turn: 1,
    step: 1,
    message: {
      role: 'tool',
      toolCallId: callId,
      content: [{ type: 'text', text }],
      isError,
      source: { kind: 'tool', callId },
      id: `t-${seq}`,
    },
    ...isError ? { error: { name: 'ToolError', code: 'TOOL_FAILED', reason: text } } : {},
  }
}

export function fakeTimers(start = 0) {
  let now = start
  let nextId = 0
  const timers = new Map()
  return {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = ++nextId
      timers.set(id, { fn, at: now + Math.max(0, Number(ms) || 0) })
      return id
    },
    clearTimeout: (id) => timers.delete(id),
    advance: (ms) => {
      const target = now + ms
      while (true) {
        let next = null
        for (const [id, timer] of timers) {
          if (timer.at > target) continue
          if (next === null || timer.at < next.timer.at) next = { id, timer }
        }
        if (next === null) break
        timers.delete(next.id)
        now = next.timer.at
        next.timer.fn()
      }
      now = target
    },
    pending: () => timers.size,
  }
}

export async function flush(times = 4) {
  for (let index = 0; index < times; index += 1) {
    await new Promise((resolve) => setImmediate(resolve))
  }
}

export function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

/**
 * Minimal fake LLM context. `prepareCall` returns a prepared call whose stream
 * yields the supplied chunks; tests can override either stage with an error.
 */
export function fakeLlm(options = {}) {
  const calls = []
  const context = {
    llm: {
      async prepareCall(config, signal) {
        calls.push({ config, signal })
        if (options.prepareError) throw options.prepareError
        if (options.onPrepare) options.onPrepare(config, signal)
        return {
          config: { ...config, maxTokens: config.maxTokens ?? 2000 },
          stream: async function* stream(streamOptions) {
            options.onStream?.(streamOptions)
            if (options.streamError) throw options.streamError
            if (options.waitForAbort === true) {
              await new Promise((resolve, reject) => {
                const keepAlive = setTimeout(() => {}, 10_000)
                const fail = (reason) => {
                  clearTimeout(keepAlive)
                  reject(reason)
                }
                if (signal?.aborted) {
                  fail(signal.reason)
                  return
                }
                signal?.addEventListener('abort', () => fail(signal.reason), { once: true })
              })
            } else if (options.delayMs !== undefined) {
              await new Promise((resolve, reject) => {
                const timer = setTimeout(resolve, options.delayMs)
                signal?.addEventListener('abort', () => {
                  clearTimeout(timer)
                  reject(signal.reason)
                }, { once: true })
              })
            }
            if (options.chunks !== undefined) {
              for (const chunk of options.chunks) yield chunk
              return
            }
            if (options.text !== null) {
              yield { type: 'text-delta', index: 0, text: options.text ?? '{"headline":"H","progress":"P","currentAction":"C","risk":null,"nextStep":null,"confidence":"high"}' }
            }
            yield { type: 'finish', reason: options.finish ?? { kind: 'stop' } }
          },
        }
      },
    },
    get: (key) => (options.services?.[key]),
    sessions: {
      list: () => options.sessions ?? [],
    },
  }
  return { context, calls }
}

export async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-task-dashboard-'))
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) }
}

/** Load client.js in a VM and expose its pure helpers and mount object. */
export async function loadClient() {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  let api
  const context = {
    window: {
      __ModuleLoader__: {
        load(module) {
          api = module.factory(() => ({
            createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
            useCallback: (fn) => fn,
            useEffect() {},
            useMemo: (fn) => fn(),
            useRef: (value) => ({ current: value }),
            useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
          }))
        },
      },
    },
    console,
    setTimeout,
    clearTimeout,
    AbortController,
  }
  const exportsLine = `    return { zh, en, STATE_ORDER, STATE_TONE, GROUP_MODES, REQUEST_TIMEOUT_MS, WATCH_POLL_MS, WATCH_REFRESH_POLL_MS, translate, clip, formatAge, formatClock, stateKey, stateLabel, reasonText, todoSummary, jobSummary, summaryView, searchable, filterTasks, groupTasks, mergeTask, mergeRefresh, applyServerEvent, copyText, copyToClipboard, createClientApi, Glyph, StateIcon, TodoStatusIcon, TaskDashboardIcon, TaskCard, SummaryBlock, JobRows, TodoRows, hasCardDetails, TaskDashboardPage, insertStyles, CSS, mount, PACKAGE_ID, NS, STATE_ROUTE, EVENTS_ROUTE, SUMMARY_ROUTE, WATCH_ROUTE, WATCH_REFRESH_ROUTE, WATCH_REPOS_ROUTE, WATCH_START_ROUTE, WATCH_VERIFY_ROUTE, WATCH_SETTINGS_ROUTE, ISSUE_FILTER_DEFAULTS, PR_FILTER_DEFAULTS, tokenizeQuery, parseWatchQuery, queryTabFor, activeFilterCount, filterWatchIssues, filterWatchPrs, matchesIssueQuery, matchesPrQuery, latestClaims, claimForTarget, claimForSession, taskForSession, linkedPrForIssue, linkedIssueForPr, issueChain, prChain, taskStateValue, projectRunningCount, projectRows, normalizePath, taskInProject, visibleBoardTasks, boardSource, boardRows, visibleRepos, repoMatchesSearch, selectionLabel, toggleRepoSelection, pickerSelection, pickerPopoverWidth, clampPickerPopoverLeft, connectionTone, failureLabel, hostLabel, failureCategory, failureDetail, startErrorMessageKey, FailureBanner, InvalidReposPanel, WatchSettingsPanel, ProjectPicker, FiltersPanel, AddRepoDialog, IssueRow, PrRow, ProjectRow, BoardList, SkeletonRows, Reviewers, ChecksChip, MergeChip, TaskStateChip, IssueStateChip, PrStateChip, SourceBadge, Chip, settingsErrorKey, createSettingsDraft, settingsReducer, settingsFlags, readStoredGroupBy, persistGroupBy, readCollapsedGroups, persistCollapsedGroups, groupCollapseKey, toggleCollapsedGroup, boardGroupId, groupBoardTasks, groupLabel };`
  vm.runInNewContext(source.replace('    // __TEST_EXPORTS__', exportsLine), context)
  return api
}

/** A response-like object for the three route handlers. */
export class FakeResponse extends EventEmitter {
  constructor() {
    super()
    this.statusCode = 200
    this.headers = {}
    this.chunks = []
    this.writableEnded = false
    this.headersSent = false
  }

  setHeader(name, value) { this.headers[name.toLowerCase()] = value }

  writeHead(status, headers = {}) {
    this.statusCode = status
    this.headersSent = true
    for (const [name, value] of Object.entries(headers)) this.headers[name.toLowerCase()] = value
    return this
  }

  write(chunk) {
    this.chunks.push(String(chunk))
    return true
  }

  end(chunk) {
    if (chunk !== undefined) this.chunks.push(String(chunk))
    this.writableEnded = true
    this.emit('close')
    return this
  }

  body() { return this.chunks.join('') }

  json() { return JSON.parse(this.body()) }
}

/** Build a request-like Readable with method, headers, and a body. */
export function fakeRequest({ method = 'GET', headers = {}, body = '', url = '/' } = {}) {
  const encoder = new TextEncoder()
  const chunks = body === '' ? [] : [encoder.encode(body)]
  const req = new (class extends Readable {
    _read() {
      const next = chunks.shift()
      if (next === undefined) this.push(null)
      else this.push(next)
    }
  })()
  req.method = method
  req.url = url
  req.headers = headers
  return req
}
