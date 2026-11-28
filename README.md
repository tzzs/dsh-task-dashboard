# DSH Task Board

A Task Board bundle for DeepSeek Harness that turns many sessions into one five-column board and asks the session's own model for a short, honest progress summary.

![Task Board, Chinese UI](docs/screenshots/board-zh.png)

## Why

A DSH user can have several sessions running at once. The sidebar shows which one is selected, not what each one is doing, how far it got, what is blocking it, or whether a background job is still alive. Task Board reads the event log of every visible session and answers those questions without a second dashboard service.

The core of v0.1 is the LM semantic summary. A deterministic action line tells you what just happened. The semantic summary tells you what it means, what is at risk, and what comes next.

## Features

- Five columns: Running, Needs attention, Background, Ready to continue, Ended.
- Correct `turn/end` and `job/settled` ordering. A turn ending does not settle a job. A missing settlement is shown as incomplete, never inferred as complete.
- Todo counts and the current in-progress todo.
- Current and last tool, bounded and redacted.
- Per-session LM summary with `headline`, `progress`, `currentAction`, `risk`, `nextStep`, and `confidence`.
- Summary batching, deduplication, dirty re-runs, timeout, cancellation, failure retention, and manual regeneration.
- Search across title, path, session id, summary text, todos, tools, and jobs.
- Live SSE updates with reconnect and heartbeat.
- Chinese and English UI.
- No DSH core changes. The plugin reads session events and never writes them.

## Install

The bundle is a local DSH plugin. Add it to a profile:

```powershell
dsh plugin --profile web add 'E:\workspaces\dsh-task-board'
dsh --profile web --port 0
```

Open the printed URL, then choose `Tasks` / `任务` in the sidebar. The plugin registers a main panel and a sidebar entry at order 30.

For an isolated acceptance profile, set `DSH_HOME` first:

```powershell
$env:DSH_HOME = 'E:\workspaces\dsh-task-board\.dsh-test'
dsh plugin --profile web add 'E:\workspaces\dsh-task-board'
dsh --profile web --port 0 --no-open
```

## How summaries are produced

The Host reduces each session into bounded facts. The summary service picks a model route in this order:

1. The target session's latest `request/header` route.
2. `agentDefaultModel` from the profile.
3. Any live session's latest route.

It calls `ctx.llm.prepareCall`, streams the response, and accepts only a strict JSON object. There is no vendor binding, no model name in the code, and no extra API key.

Triggers are deliberately sparse:

- Immediate: turn start, turn end, a todo change that alters completed or in-progress counts, job registration, job settlement, tool error.
- Batched: 6 ordinary events or 25 seconds without an update.
- One request per session. New events mark the session dirty. The old summary stays visible while the new one is generated.
- At most two summaries run at once. Plugin unload aborts work and clears timers.

If the model fails, the previous summary stays and the card shows a retry. The model's internal error text never reaches the UI.

## Data and security

- Every route calls `connection.requestRejection`. Connection is a required dependency; a missing service returns 503.
- Request bodies are capped at 16 KiB. Methods and content types are checked.
- Tool arguments are cut to 160 characters, tool results to 240, assistant excerpts to 500. The model gets at most 8 recent key events and 12000 characters total.
- Secrets are redacted before storage, before the prompt, and before the page. This covers private key blocks, Bearer values, JWTs, common API key prefixes, named token/secret assignments, and URL credentials.
- Summaries are stored in `<DSH_HOME>/task-board/summaries.json`, capped at 200 sessions, with an atomic write. No logs, prompts, or transcripts are stored there.
- The plugin never appends to a session log.

## Screenshots

| Chinese | English |
| --- | --- |
| ![Chinese board](docs/screenshots/board-zh.png) | ![English board](docs/screenshots/board-en.png) |
| ![Expanded summary](docs/screenshots/board-zh-expanded.png) | ![Expanded summary in English](docs/screenshots/board-en-expanded.png) |

Search and restart recovery:

![Search by summary](docs/screenshots/board-zh-search.png)

![Restart recovery](docs/screenshots/board-restart.png)

## Development

The host and client are plain ESM. There is no build step and no runtime dependency on DSH packages.

```bash
npm test               # all tests
npm run test:client    # browser-half tests only
npm run sync-locale    # regenerate locale/*.json from client.js
node --check client.js
```

Tests import the source directly. The client tests load `client.js` in a Node VM with a fake module loader, React, fetch, and EventSource, so the shipped factory is what runs.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Event and wire contract](docs/EVENT-CONTRACT.md)
- [Manual acceptance](docs/MANUAL-ACCEPTANCE.md)

## Known limits

- Subagent sessions are not board tasks.
- Cold restore is capped at the 50 most recent persisted sessions.
- A very long log is restored from its tail and marked as incomplete history.
- Archived sessions are ended through the workspace archive set and archive events.
- Summary quality depends on the bounded facts. Low confidence is surfaced rather than hidden.
- The routes require the DSH Connection service; a profile without it does not load the plugin.

## License

MIT.
