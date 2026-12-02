# Architecture

Task Dashboard is one DSH bundle with a host half (`index.js`, `lib/`) and a browser half (`client.js`). It reads session events, never writes them, and never changes DSH core.

```
DSH session events
  session/created, session/event, session/disposed
        |
        v
  Task store (lib/store.js)
        |  pure reducer (lib/reducer.js)
        |  per-session facts
        v
  Summary scheduler (lib/summary/scheduler.js)
        |  important events / debounce / dirty flag
        v
  LM summary service (lib/summary/service.js)
        |  ctx.llm.prepareCall, strict JSON
        v
  Summary store (<DSH_HOME>/task-dashboard/summaries.json)
        |
        v
  HTTP + SSE (lib/http/routes.js, lib/http/sse.js)
        |
        v
  Kanban client (client.js)

gh CLI (issues, pull requests, checks, reviewers)
        |
        v
  Watch service (lib/watch/service.js)
        |  per-repository cache, refresh, quota gate
        |  auto-claim through the Host Session API
        v
  Watch store (<DSH_HOME>/task-dashboard/watch.json)
        |
        v
  HTTP watch routes (lib/http/routes.js)
        |
        v
  Task Watch client (client.js)
```

## Modules

| File | Responsibility |
| --- | --- |
| `index.js` | Cordis entry. Registers three routes, subscribes to session events, wires the store, scheduler, persistence, and restore. |
| `lib/constants.js` | State vocabulary, route paths, bounds, defaults. |
| `lib/redact.js` | Secret redaction, Unicode-safe truncation, one-line normalization. |
| `lib/reducer.js` | Pure session-event reducer and the `TaskSnapshot` projection. |
| `lib/store.js` | Per-session facts, summary state, change deltas, lifecycle. |
| `lib/restore.js` | Best-effort restore of persisted sessions through `ctx.sessionQuery`. |
| `lib/persistence.js` | Atomic JSON store for the current and previous summary per session. |
| `lib/summary/prompt.js` | Bounded model input, system prompt, user prompt. |
| `lib/summary/parse.js` | Strict JSON parser, schema validation, summary sanitization. |
| `lib/summary/service.js` | Route selection, timeout, cancellation, stream assembly. |
| `lib/summary/scheduler.js` | Per-session queue, one in-flight request, dirty flag, global fan-out cap. |
| `lib/http/routes.js` | Request fence, body bounds, state, SSE, summary endpoints. |
| `lib/http/sse.js` | Named SSE frames, heartbeat, client cap, teardown. |
| `lib/watch/gh.js` | The only `gh` invocations, serialized with a minimum spacing, GraphQL quota probe. |
| `lib/watch/parse.js` | Pure normalization of gh rows into issues, pull requests, checks, reviewers, and merge state. |
| `lib/watch/query.js` | The search grammar and the structured filter semantics. |
| `lib/watch/store.js` | Atomic store for watched repositories, the seen-issue watermark, and the claim audit. |
| `lib/watch/claim.js` | The claim prompt and the single orchestration entry that starts a DSH session. |
| `lib/watch/service.js` | Per-repository cache, timed and manual refresh, failure isolation, auto-claim, read model. |
| `client.js` | Main panel, sidebar entry, module switch, project picker, board and list views, watch lists, filters, summary states, SSE client. |

## Event collection

`index.js` subscribes to the Host session feed:

- `session/created`: ingest a newly live session.
- `session/event`: apply one committed event and classify it for the scheduler.
- `session/disposed`: cancel pending summary work and mark the task as restored or remove it when it cannot be persisted.

At plugin load, every live session from `ctx.sessions.list()` is ingested. Persisted sessions are then restored through `ctx.sessionQuery.listSessions()` and `readSession()`. Restoration is capped at 50 cold sessions. A cold log is capped at 2000 events, keeping the tail; the title and last human goal are folded from the dropped prefix. A truncated or unreadable log is marked with `freshness.historyIncomplete`; an unreadable log also becomes `attention` with `history_unavailable`.

The reducer ignores duplicates and older sequence numbers. A forward sequence gap marks history incomplete. Unknown events advance the sequence and freshness without changing state. Subagent sessions are excluded.

## State model

The reducer owns facts, not presentation text. `buildSnapshot` derives the board state from facts and the separately owned summary state.

Priority:

1. A failed, blocked, max-token, interrupted, failed-job, or failed-tool condition is `attention`.
2. An active turn or pending tool call is `running`.
3. A turn that ended normally while a job is still running is `background`.
4. A normally completed turn with no running job is `continuable`.
5. An explicit cancellation or fork-only end is `ended`.

The ordering is deliberate. `turn/end` does not settle jobs. `job/settled` may arrive after `turn/end`. A job without a settlement stays `settled: false`, and the client labels it as incomplete when the turn is no longer active. The board never computes a completion percentage. Archive state comes from `workspaceRegistry.archivedSessionIds` and the `workspace/session-archived` and `workspace/session-unarchiving` events. An archived session is `ended` with the `archived` reason. A disposed session with an open turn becomes `attention` with `turn_interrupted` and no phantom tool.

## Summary pipeline

Inputs are assembled from the goal, current state, turn and step, current and last tool, todos, jobs, up to 8 recent key events, a bounded assistant excerpt, and the previous summary. Every field is redacted and bounded before it reaches the prompt. The total input is capped at 12000 characters, inside the 4000 to 6000 token budget.

Route selection is dynamic:

1. The target session's latest `request/header` route.
2. `ctx.agentDefaultModel.currentSelection()`.
3. Any live session's latest request route.

No vendor, model name, or API key is hardcoded. The service uses `ctx.llm.prepareCall` and the prepared stream. The call has a 2000 token output cap, and its configure callback selects the least advertised reasoning effort so reasoning tokens cannot consume the whole budget before JSON begins. It does not invoke tools or mutate a session.

Triggering:

- Immediate: turn start, turn end, todo changes that alter completed or in-progress counts, job registration, job settlement, tool error.
- Batched: 6 ordinary key events or 25 seconds without an update.
- Active sessions refresh through the same path, so a running turn is never waiting for a turn end to update.
- Session end: turn end is the final summary trigger for a completed turn. Session disposal also requests a final summary when the last summary is behind the session facts.

Concurrency:

- One request per session.
- New events set a dirty flag while a request is running.
- A dirty session starts a second pass when the first settles, subject to a 20 second success interval.
- A failed pass waits 60 seconds before another automatic attempt. Manual retry bypasses the interval.
- The old summary stays visible while `summaryStatus` is `generating`.
- At most two summaries run globally.
- Plugin unload aborts in-flight requests and clears timers.

Failures keep the previous summary and set `summaryStatus` to `failed`. The client exposes a retry. Provider error detail never reaches the UI.

## Persistence

Successful summaries are written to `<DSH_HOME>/task-dashboard/summaries.json` with a temporary file and an atomic rename. The file holds only the current and previous summary per session, capped at 200 sessions. It never holds logs, prompts, tool output, or transcripts. A missing or corrupt file is an empty store. The plugin does not append session events, which keeps every session log read-only and avoids the non-ignorable-event failure mode.

## HTTP and SSE

Every route calls `connection.requestRejection`. The Connection service is a required dependency; a missing service fails closed with 503. Methods, content types, and body size are checked. Replies never contain internal error detail.

- `GET /task-dashboard/state`: version, generation time, tasks.
- `GET /task-dashboard/events`: SSE snapshot plus `upsert`, `patch`, `summary`, and `remove` frames.
- `POST /task-dashboard/summary`: manual summary request for one session, deduplicated by the scheduler.
- `GET /task-dashboard/watch`: the watch read model: platform, viewer, GitHub status, repositories, issues, pull requests, failures, and claims.
- `POST /task-dashboard/watch/refresh`: starts a refresh for one repository or for all of them, and answers 202.
- `POST /task-dashboard/watch/repos`: add, remove, or update one watched repository.
- `POST /task-dashboard/watch/start`: start one DSH session for an issue or a pull request.

SSE uses a 20 second heartbeat, caps concurrent clients at 20, and closes cleanly on plugin unload.

## Client

The browser half registers `main` with key `task-dashboard` and `sidebar.panellist` with id `task-dashboard` and order 30. It uses the DSH slot, locale, and workspace navigation services. The board has five columns, per-column counts, search across title, path, session id, summary, todo content, and tool and job labels, a live connection indicator, and empty and offline states. A ready summary offers manual regeneration. A card can expand job and todo details even before its first summary exists.

The board can group the same filtered rows by repository, source, or status. Status and source groups stay in a fixed order; repository groups appear only when they contain a row, with unmapped sessions in a final `unassigned` group. Group headers are buttons with `aria-expanded` and a count. The grouping mode and the collapsed keys are stored in `localStorage`, so a reload restores the layout; `none` keeps the original five columns.

Task Watch settings open in a centered modal dialog over a scrim. It carries `role="dialog"`, `aria-modal`, a labelled title and description, autofocus and select on the input, an Escape close that stops propagation, and a Tab trap over its own focusable controls. The page does not reserve or shift space, so the board keeps its full width while the dialog is open. The draft is one value with a saved baseline and a status; a reducer owns the transitions, so save is disabled until the value changes and no contradictory flags can coexist. Save and restore results stay in the dialog: a specific error code, a `Create directory` action for a missing path, or the saved note with the new effective path.

A session title comes from the latest `session/title` event. When a session has no title, the first user message is used; a session with neither falls back to `Session <id>`. The first message is folded from the dropped restore prefix too, so truncation does not turn a titled session back into an id.

Cards show the deterministic action, the LM summary, a summary status badge, todo counts, job status, the current or last tool, risk and next step when expanded, and the data-integrity markers. The deterministic text is always labeled separately and is never presented as a semantic summary.

All colors come from `--dsw-alias-*` theme variables. State is conveyed by text and a glyph, not color alone. Long text is clamped in the card and available in the expanded detail or tooltip. A summary older than the task's latest event shows a stale-basis hint.

## Task Watch

Task Watch reads GitHub through the `gh` CLI only. The plugin stores no credential
and no GitHub payload. Each repository has its own cache, its own failure state,
and its own retry. A failed repository keeps the rows it had and never removes
the rows of a healthy repository.

`gh` calls are serialized with a minimum spacing because parallel GraphQL
queries trip GitHub's secondary limits. Before a refresh cycle the service reads
the remaining GraphQL points over REST; a low budget waits for the reset instead
of burning the account.

The first successful load of a repository records its current issues as seen, so
auto-claim never releases a backlog. With auto-claim on, a newly opened issue
starts one session through the Host Session API: `sessionController.create`
mints the session and `sessionController.prompt` delivers the message. The
plugin runs no agent loop of its own and contains no merge call. Every
successful claim is written to the watch store with its repository, issue,
trigger, and session, and the client lists that audit under the Projects tab.

The claim prompt names the issue or pull request, the repository, the local
checkout, and the URL, and it forbids merging.

## DSH interfaces used

- `ctx.sessions.list`, `session/created`, `session/event`, `session/disposed`.
- `session.header`, `session.snapshotEvents()`, `session.requestHeader()`.
- `ctx.sessionQuery.listSessions()` and `readSession()` when mounted.
- `ctx.webServer.register({ kind: 'exact', path, handler })`.
- `ctx.get('connection').requestRejection(req)`.
- `ctx.llm.prepareCall(config, signal)` and the prepared stream.
- `ctx.get('agentDefaultModel').currentSelection()` when mounted.
- `ctx.get('sessionController').create()` and `.prompt()` when a watch claim
  starts a session; `ctx.get('agents').create()` is the fallback route.
- Client: `ctx.slots`, `ctx.locale`, `ctx.uiWorkspace.openSession`, `ctx.styles`.

## Failure behavior

- One malformed session or event cannot stop other sessions.
- A log read failure keeps a card with an incomplete-history marker.
- A summary failure keeps the previous summary and offers retry.
- A missing model route is a failed summary, never a rule-generated substitute.
- SSE write failures remove only the broken client.

## Known limits

- Subagent sessions are not board tasks.
- Persisted sessions older than the 50 most recent are not restored.
- Cold restore keeps the tail of very long logs and marks them incomplete.
- The routes require the Connection service; a profile without it does not load the plugin.
- The initial live read uses `session.snapshotEvents()`, which DSH `0.2.2-rc.5` still provides. If a future host removes it, the task is marked `history_unavailable` instead of rendering an empty card.
- The LM summary is only as good as the bounded facts; low confidence is surfaced rather than hidden.
- Task Watch reads the last 30 issues and 30 pull requests of a watched
  repository and refreshes every 3 minutes by default.
- GitHub's GraphQL budget is shared. A low budget delays the refresh until the
  reset, so the lists can show a rate-limit state instead of fresh rows.
- Auto-claim needs an existing local checkout. Without one the start fails with
  `path-missing` and no session is created.
