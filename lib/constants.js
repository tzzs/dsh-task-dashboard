/** Shared vocabulary for the Task Dashboard Host, HTTP layer, Client, and tests. */

export const VERSION = '0.1.0'

export const STATES = Object.freeze({
  running: 'running',
  attention: 'attention',
  background: 'background',
  continuable: 'continuable',
  ended: 'ended',
})

/** Board column order. */
export const STATE_ORDER = Object.freeze([
  STATES.running,
  STATES.attention,
  STATES.background,
  STATES.continuable,
  STATES.ended,
])

export const SUMMARY_STATUSES = Object.freeze(['idle', 'queued', 'generating', 'ready', 'failed'])

export const ROUTES = Object.freeze({
  state: '/task-dashboard/state',
  events: '/task-dashboard/events',
  summary: '/task-dashboard/summary',
  watch: '/task-dashboard/watch',
  watchRefresh: '/task-dashboard/watch/refresh',
  watchRepos: '/task-dashboard/watch/repos',
  watchStart: '/task-dashboard/watch/start',
  watchVerify: '/task-dashboard/watch/verify',
  watchSettings: '/task-dashboard/watch/settings',
})

export const LIMITS = Object.freeze({
  maxRestoreEvents: 2000,
  maxTodos: 200,
  maxJobs: 100,
  maxRecentEvents: 8,
  toolArgumentChars: 160,
  toolResultChars: 240,
  assistantChars: 500,
  userGoalChars: 500,
  errorChars: 240,
  titleChars: 120,
  stateDetailChars: 160,
  summaryHeadlineChars: 120,
  summaryProgressChars: 260,
  summaryActionChars: 200,
  summaryRiskChars: 200,
  summaryNextChars: 200,
  summaryInputChars: 12000,
  // The cap covers hidden reasoning plus the JSON object, not only visible text.
  summaryMaxOutputTokens: 2000,
  summaryTimeoutMs: 30000,
  summaryMinIntervalMs: 20000,
  summaryFailureBackoffMs: 60000,
  summaryDebounceMs: 25000,
  summaryEventThreshold: 6,
  summaryMaxConcurrent: 2,
  httpBodyBytes: 16 * 1024,
  sseHeartbeatMs: 20000,
  sseMaxClients: 20,
  sseMaxBufferedBytes: 1000000,
  staleMs: 5 * 60 * 1000,
  persistMaxSessions: 200,
  watchMaxRepos: 20,
  watchMaxIssues: 30,
  watchMaxPrs: 30,
  watchMaxSeen: 500,
  watchMaxClaims: 500,
  watchRefreshMs: 600000,
  watchGhSpacingMs: 400,
  watchMinGraphqlPoints: 800,
  watchRateLimitCooldownMs: 600000,
  watchCacheMs: 30000,
  watchGhTimeoutMs: 20000,
  watchTitleChars: 200,
  watchLabelChars: 60,
  watchBodyChars: 2000,
})

export const WATCH_RECORD_VERSION = 1

export const EVENT = Object.freeze({
  turnStart: 'turn/start',
  turnEnd: 'turn/end',
  stepStart: 'step/start',
  stepEnd: 'step/end',
  toolCall: 'tool/call',
  toolResult: 'tool/result',
  todoWrite: 'todo/write',
  jobRegistered: 'job/registered',
  jobSettled: 'job/settled',
  userMessage: 'user/message',
  assistantMessage: 'assistant/message',
  sessionTitle: 'session/title',
  requestHeader: 'request/header',
})

export const SUMMARY_RECORD_VERSION = 1
