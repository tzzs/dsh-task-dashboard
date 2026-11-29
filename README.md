# DSH Task Board

[![CI](https://github.com/tzzs/dsh-task-board/actions/workflows/ci.yml/badge.svg)](https://github.com/tzzs/dsh-task-board/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@tanzz/dsh-task-board.svg)](https://www.npmjs.com/package/@tanzz/dsh-task-board)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/tzzs/dsh-task-board/blob/main/LICENSE)

A Task Board bundle for DeepSeek Harness that turns many sessions into one five-column board and asks the session's own model for a short, honest progress summary.

![Task Board, Chinese UI](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-zh.png)

## Why

A DSH user can have several sessions running at once. The sidebar shows which one is selected, not what each one is doing, how far it got, what is blocking it, or whether a background job is still alive. Task Board reads the event log of every visible session and answers those questions without a second dashboard service.

The core of v0.1 is the LM semantic summary. A deterministic action line tells you what just happened. The semantic summary tells you what it means, what is at risk, and what comes next.

## Features

- Five columns: Running, Needs attention, Background, Ready to continue, Ended.
- One custom SVG icon family for state, column, card, and Todo status cues, so shape carries meaning beside color.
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

There are two install paths. Both register the same bundle in a DSH profile.

### From npm

The package is published as `@tanzz/dsh-task-board`. This path is available after the first npm release.

```bash
dsh plugin --profile web add @tanzz/dsh-task-board
dsh --profile web --port 0
```

### From a local checkout

Use this while developing the plugin or when you want to run an unreleased commit.

```bash
dsh plugin --profile web add 'E:\workspaces\dsh-task-board'
dsh --profile web --port 0
```

On POSIX, use `/path/to/dsh-task-board`. DSH profile management uses pnpm, which corepack can provide. For an isolated acceptance profile, set `DSH_HOME` before the two commands.

Open the printed URL, then choose `Tasks` / `任务` in the sidebar. The plugin registers a main panel and a sidebar entry at order 30.

## Usage

Choose `Tasks` / `任务` in the sidebar. The board has five columns.

| Column | Meaning |
| --- | --- |
| Running | A turn or tool call is active. |
| Needs attention | A turn, tool, or background job failed, the turn was interrupted, or history is incomplete. |
| Background | The main turn ended, but a background job is still running. |
| Ready to continue | The last turn completed and no job is running. |
| Ended | The session was explicitly cancelled or archived. |

Each card shows the session title, project path, agent, state and reason, turn and step, current or last tool, todo progress, background job status, start and last-active time, the latest deterministic action, and the semantic summary. Expand a card for `currentAction`, `risk`, `nextStep`, `confidence`, the generation time, job details, and the todo list. A card with no summary yet can still expand its job and todo details.

Use the search box to match a session title, project path, session id, summary text, todo content, tool name, or job label. The connection indicator shows the live SSE state. A failed summary keeps the previous text and offers a retry. A ready summary offers manual regeneration.

### Configure LM summaries

Task Board does not need a new API key or a separate model service. It uses the model capability already available in the DSH profile:

1. The target session's latest `request/header` route.
2. `agentDefaultModel` from the profile.
3. Any live session's latest route.

No vendor, model name, or key is hardcoded. If no route can be prepared, the card shows a failed summary with a retry button. Rule-built text is never presented as an LM summary.

Summaries are stored in `<DSH_HOME>/task-board/summaries.json`, capped at 200 sessions. The plugin never appends to a session log.

## How summaries are produced

The Host reduces each session into bounded facts. It calls `ctx.llm.prepareCall`, streams the response, and accepts only a strict JSON object.

Triggers are deliberately sparse:

- Immediate: turn start, turn end, a todo change that alters completed or in-progress counts, job registration, job settlement, tool error.
- Batched: 6 ordinary events or 25 seconds without an update.
- Active sessions keep refreshing through the same path, so a running turn's card stays current.
- One request per session. New events mark the session dirty. The old summary stays visible while the new one is generated.
- At most two summaries run at once. Plugin unload aborts work and clears timers.
- A successful automatic pass waits 20 seconds before the next one. A failed pass waits 60 seconds. A manual retry bypasses both delays.

The summary call has a 2000 token output cap. When the route advertises reasoning efforts, it uses the least effort so the JSON response has room to finish. If the model fails, the previous summary stays and the card shows a retry. The model's internal error text never reaches the UI.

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
| ![Chinese board](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-zh.png) | ![English board](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-en.png) |
| ![Expanded summary](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-zh-expanded.png) | ![Expanded summary in English](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-en-expanded.png) |

Search and restart recovery:

![Search by summary](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-zh-search.png)

![Restart recovery](https://raw.githubusercontent.com/tzzs/dsh-task-board/main/docs/screenshots/board-restart.png)

## Development

The host and client are plain ESM. There is no compile step and no runtime dependency on DSH packages. `prepack` runs the syntax gate before npm packs the tarball.

```bash
npm ci
npm run typecheck      # node --check over runtime, scripts, and tests
npm test               # all tests
npm run test:client    # browser-half tests only
npm run check          # typecheck + all tests
npm run release:check  # manifest, lockfile, and release config consistency
npm run package:check  # exact npm pack contents
```

Tests import the source directly. The client tests load `client.js` in a Node VM with a fake module loader, React, fetch, and EventSource, so the shipped factory is what runs.

## Releases

The repository uses [Release Please](https://github.com/googleapis/release-please) with Conventional Commits.

1. Merge a change to `main`. Release Please opens or updates a release PR.
2. Merge the release PR. Release Please creates the version tag and GitHub Release.
3. The `Publish npm package` workflow runs on the published release, checks the tag, and runs `npm publish --access public --provenance`.

The publish job needs a repository secret named `NPM_TOKEN` with publish access to the `@tanzz` scope. Provenance also needs the repository to be public and the workflow to have `id-token: write`.

## Documentation

- [Architecture](https://github.com/tzzs/dsh-task-board/blob/main/docs/ARCHITECTURE.md)
- [Event and wire contract](https://github.com/tzzs/dsh-task-board/blob/main/docs/EVENT-CONTRACT.md)
- [Manual acceptance](https://github.com/tzzs/dsh-task-board/blob/main/docs/MANUAL-ACCEPTANCE.md)
- [Test results](https://github.com/tzzs/dsh-task-board/blob/main/docs/TEST-RESULTS.md)

## Known limits

- Subagent sessions are not board tasks.
- Cold restore is capped at the 50 most recent persisted sessions.
- A very long log is restored from its tail and marked as incomplete history.
- Archived sessions are ended through the workspace archive set and archive events.
- Summary quality depends on the bounded facts. Low confidence is surfaced rather than hidden.
- The routes require the DSH Connection service; a profile without it does not load the plugin.

## License

MIT.
