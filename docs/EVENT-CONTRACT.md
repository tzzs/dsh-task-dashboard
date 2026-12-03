# Event and Wire Contract

This document is the contract between the DSH session log, the Task Dashboard host, and the browser client. It describes what the plugin reads, what it derives, and what it sends.

## 1. Session events consumed

The Host feed supplies `session/created`, `session/event`, and `session/disposed`. The reducer handles these event types:

| Event | Fields used | Effect |
| --- | --- | --- |
| `user/message` | `message.source.kind`, text blocks | Records the latest human goal and a recent event. Synthetic context is ignored for the goal. |
| `assistant/message` | `message.content` text blocks | Records a bounded assistant excerpt and a recent event. |
| `turn/start` | `turn` | Opens the turn, clears pending tools, records activity. |
| `turn/end` | `turn`, `reason.kind`, `reason.reason.kind`, `reason.error.code` | Closes the turn, clears pending tools, records the terminal reason. |
| `step/start` | `turn`, `step` | Updates the current step. |
| `step/end` | `turn`, `step` | Updates the current step. |
| `tool/call` | `callId`, `name`, `arguments` | Adds a pending tool. The latest pending call is the current tool. Arguments are reduced to a bounded one-line summary. |
| `tool/result` | `message.toolCallId`, `message.isError`, `message.content`, `error.reason`, `error.code` | Removes the pending call and records the last tool outcome. A failed result sets a tool error. |
| `todo/write` | `todos[]` | Replaces the whole list. |
| `job/registered` | `jobId`, `kind`, `label`, `startedAt` | Creates a running job with `settled: false`. |
| `job/settled` | job fields plus `finishedAt`, `status`, `cause`, `producerReported`, `detail` | Writes the terminal job state. |
| `session/title` | `title` | Updates the card title. |
| `request/header` | `header.config.provider`, `header.config.model` | Records the session's model route for summaries. |

Unknown events, plugin records, and event types outside this table advance `lastEventSeq` and `lastActiveAt` but do not change state.

## 2. Ordering and duplicates

- Events are applied in sequence order.
- An event with `seq <= lastEventSeq` is ignored.
- A forward gap marks `freshness.historyIncomplete` because the missing events cannot be reconstructed.
- A duplicate or older event never regresses state.
- A restored log may start above seq 0 when the 2000-event tail cap is applied. That truncation is also marked incomplete.
- Subagent sessions (`header.origin === 'subagent'`) are excluded at ingest.

## 3. Derived state

`buildSnapshot` uses the latest turn end only when its `turn` equals the current turn. Older turn failures do not taint a newer turn.

| Priority | Condition | State | Reason code |
| --- | --- | --- | --- |
| 1 | Session is archived | `ended` | `archived` |
| 1 | History could not be read | `attention` | `history_unavailable` |
| 1 | Latest turn ended `error` | `attention` | `turn_error` |
| 1 | Latest turn ended `blocked` | `attention` | `turn_blocked` |
| 1 | Latest turn ended `max-tokens` | `attention` | `turn_max_tokens` |
| 1 | Latest turn ended `interrupted` | `attention` | `turn_interrupted` |
| 1 | Latest settled job failed | `attention` | `job_failed` |
| 1 | Last tool failed after the turn ended | `attention` | `tool_failed` |
| 2 | Active turn with a pending tool | `running` | `tool_running` |
| 2 | Active turn | `running` | `turn_running` |
| 3 | Turn ended, at least one job is running or stopping | `background` | `jobs_running` |
| 4 | Latest turn ended `aborted` with no running job | `ended` | `turn_cancelled` |
| 4 | Latest turn ended `forked` with no running job | `ended` | `session_forked` |
| 5 | A turn completed normally with no running job | `continuable` | `turn_completed` |
| 5 | No turn yet | `continuable` | `empty` |

`turn/end` does not settle jobs. `job/settled` may arrive after it. A job with no settlement keeps `settled: false` and `status: "running"`. The client shows "status incomplete" when that job belongs to a task whose turn is no longer active. A missing settlement is never treated as completion.

The latest settled job outcome drives the `job_failed` attention state. An earlier failed job remains visible in the job list and in the model input, but a later successful settlement returns the task to its turn-derived state. A tool or turn error is cleared when the same family succeeds: a later successful tool result, a new turn start, or a later completed or killed job.

## 4. TaskSnapshot

```ts
type TaskSnapshot = {
  sessionId: string
  title: string
  projectPath: string
  agentId: string
  state: 'running' | 'attention' | 'background' | 'continuable' | 'ended'
  stateReason: {
    code: string
    turn?: number
    tool?: string
    count?: number
    jobId?: string
    jobLabel?: string
  }
  startedAt: number
  lastActiveAt: number
  activeTurn: boolean
  turn: number | null
  step: number | null
  currentTool: {
    callId: string
    name: string
    argumentsSummary: string
    startedAt: number
  } | null
  lastTool: {
    name: string
    callId: string
    ok: boolean
    summary: string
    finishedAt: number
    errorCode: string | null
  } | null
  todos: Array<{ content: string; status: 'pending' | 'in_progress' | 'completed' }>
  jobs: Array<{
    id: string
    kind: string
    label: string
    status: 'running' | 'stopping' | 'completed' | 'killed' | 'failed'
    settled: boolean
    startedAt: number
    finishedAt: number | null
    detail: string
    cause: string
    producerReported: boolean
  }>
  deterministicSummary: string
  semanticSummary: Summary | null
  summaryStatus: 'idle' | 'queued' | 'generating' | 'ready' | 'failed'
  freshness: {
    lastEventSeq: number
    historyIncomplete: boolean
    stale: boolean
  }
  live: boolean
}
```

`deterministicSummary` is a rule-built action line. It is not an LM summary and is always labeled as deterministic in the UI.

## 5. Summary object

```ts
type Summary = {
  headline: string
  progress: string
  currentAction: string
  risk: string | null
  nextStep: string | null
  confidence: 'high' | 'medium' | 'low'
  generatedAt: number
  basedOnEventSeq: number
}
```

The model must return strict JSON with exactly `headline`, `progress`, `currentAction`, `risk`, `nextStep`, and `confidence`. Markdown fences, surrounding prose, arrays, and missing required fields are rejected. Missing or unknown confidence becomes `low`. Missing `risk` or `nextStep` becomes `null`. Output fields are redacted and truncated again before storage.

## 6. HTTP

Every route calls `connection.requestRejection` before doing work. Connection is a required service; if it is missing, the route returns 503. Methods and content types are checked, and replies never include internal error detail.

### GET `/task-dashboard/state`

```json
{
  "ok": true,
  "generatedAt": 1760000000000,
  "version": "0.1.0",
  "tasks": [ /* TaskSnapshot[] */ ]
}
```

### POST `/task-dashboard/summary`

Request:

```json
{ "sessionId": "session-..." }
```

Rules: `content-type: application/json`; body at most 16 KiB; `sessionId` matches `[A-Za-z0-9._:-]{1,200}`; the session must exist.

Response:

```json
{ "ok": true, "sessionId": "session-...", "summaryStatus": "queued" }
```

The scheduler deduplicates a second request for the same session. A running or queued request returns the current status. A manual request bypasses the automatic success interval and the failure backoff.

Errors use `{ "ok": false, "error": { "code": "..." } }` with codes `bad-request`, `unsupported-media-type`, `payload-too-large`, `not-found`, `too-many-streams`, or `internal-error`.

### GET `/task-dashboard/events`

`text/event-stream`. On connect the server sends a `snapshot` frame. It then broadcasts:

| Frame | Payload |
| --- | --- |
| `snapshot` | `{ type, generatedAt, version, tasks }` |
| `upsert` | `{ type, task }` |
| `patch` | `{ type, sessionId, patch }` where `patch` is the task without summary fields |
| `summary` | `{ type, sessionId, semanticSummary, summaryStatus }` |
| `remove` | `{ type, sessionId }` |

A heartbeat comment `: ping` is written every 20 seconds. Concurrent clients are capped at 20. A client whose response buffer exceeds 1 MB is closed instead of buffered without bound. The route runs the Connection request fence before opening the stream.

## 7. Persistence file

`<DSH_HOME>/task-dashboard/summaries.json`:

```json
{
  "version": 1,
  "updatedAt": 1760000000000,
  "summaries": {
    "session-...": {
      "current": { /* Summary */ },
      "previous": { /* Summary | null */ },
      "updatedAt": 1760000000000
    }
  }
}
```

The file is written through a temporary file and an atomic rename. It is capped at 200 sessions. It holds no logs, prompts, tool output, or transcript content.

## 8. Bounds and redaction

| Material | Bound |
| --- | --- |
| Tool arguments | 160 characters |
| Tool result | 240 characters |
| Assistant excerpt | 500 characters |
| User goal | 500 characters |
| Todo list | 200 entries stored, 12 prioritized for the prompt |
| Job list | 100 stored, 6 prioritized for the prompt |
| Recent key events | 8 |
| Summary model input | 12000 characters |
| Summary output | 2000 tokens, 30 second timeout, least advertised reasoning effort |
| HTTP body | 16 KiB |

Redaction covers private key blocks, Bearer values, JWTs, `sk-`/`pk-`/`rk-` keys, GitHub and Slack tokens, AWS access keys, named `token`/`secret`/`password`/`api_key` assignments, URL credentials, and control characters. Redaction is applied to stored facts, the model prompt, model output, and HTTP/SSE payloads.
