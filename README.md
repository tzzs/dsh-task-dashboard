# DSH Task Dashboard

[![CI](https://github.com/tzzs/dsh-task-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/tzzs/dsh-task-dashboard/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/@tanzz/dsh-task-dashboard.svg)](https://www.npmjs.com/package/@tanzz/dsh-task-dashboard)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/tzzs/dsh-task-dashboard/blob/main/LICENSE)

A Task Dashboard bundle for DeepSeek Harness that turns many sessions into one five-column board and asks the session's own model for a short, honest progress summary.

![Task Dashboard, Chinese UI](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh.png)

## Why

A DSH user can have several sessions running at once. The sidebar shows which one is selected, not what each one is doing, how far it got, what is blocking it, or whether a background job is still alive. Task Dashboard reads the event log of every visible session and answers those questions without a second dashboard service.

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
- A board view and a list view. The list row carries a state dot, the title, the
  source badge (session or GitHub number), a one-line summary, the state, and the
  update time. A session title is shown when DSH has one; a title-less session
  uses the first user message, and only an empty session falls back to its id.
- Board grouping by repository, source (session or GitHub), or status. Each group
  header collapses with its own count; the grouping mode and every collapsed
  group survive a reload. The default view keeps the five status columns.
- Task Watch: Issues, PRs, and Projects lists over watched GitHub repositories.
- One row shows the issue state, the pull request state with its checks, and the
  DSH task state of the session started for it.
- GitHub-like query syntax: `is:issue`, `is:pr`, `is:open`, `is:closed`,
  `is:merged`, `is:draft`, `author:`, `label:`, `assignee:`, `review:`, and free
  text.
- Per-repository auto-claim for new issues, off by default, audited per claim.
- A failure banner that names each failed project, classifies the reason (host,
  GitHub remote, missing repository, permissions, gh auth, gh missing, timeout,
  rate limit, unknown), gives the next step, and retries one repository at a
  time.
- A `Check watched items` action that finds invalid watches (missing repository,
  no GitHub remote, unreachable checkout) and offers to remove them.
- Configurable project root with the DSH default workspace as its fallback,
  path validation (including a real write probe), explicit directory creation,
  and reset. The setting lives in a right-side panel that leaves the board data
  in place and closes with Escape or its own button.
- Claim preparation: fetch an existing checkout, `gh repo clone` a missing one,
  then work in `.agents/worktrees/<task-id>` on a stable branch.
- Chinese and English UI.
- No DSH core changes. The plugin reads session events and never writes them.

## Install

There are two install paths. Both register the same bundle in a DSH profile.

### From npm

The package is published as `@tanzz/dsh-task-dashboard`. This path is available after the first npm release.

```bash
dsh plugin --profile web add @tanzz/dsh-task-dashboard
dsh --profile web --port 0
```

### From a local checkout

Use this while developing the plugin or when you want to run an unreleased commit.

```bash
dsh plugin --profile web add 'E:\workspaces\dsh-task-dashboard'
dsh --profile web --port 0
```

On POSIX, use `/path/to/dsh-task-dashboard`. DSH profile management uses pnpm, which corepack can provide. For an isolated acceptance profile, set `DSH_HOME` before the two commands.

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

The `Group by` control switches the board between the five status columns and
one list of collapsible groups. Group by repository, by source (sessions or
GitHub), or by status. Each header shows its count and collapses on click. The
chosen mode and the collapsed groups are stored in the browser, so the next
visit opens the same layout.

![Board grouped by repository](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-groups.png)

### Task Watch

Switch the module in the top bar to `Task Watch` / `任务监听`. The module has
three lists: `Issues`, `PRs`, and `Projects`.

Watch a repository from the project picker in the top bar, or from the `Projects`
tab. A watched repository needs an `owner/name` pair and the local checkout
path, so a started task runs in the right directory.

| List | What it shows |
| --- | --- |
| Issues | ID, title and context, issue state, the pull request that closes it, the DSH task state, the update time, and a `Start` action. |
| PRs | ID, title and context, reviewers, checks, merge state, the DSH task state, the update time, and a `Start` menu. |
| Projects | Repository, issue and PR counts, running tasks, connection state, and the auto-claim switch. |

The `Filters` popover holds the structured filters, and the query box understands
`is:issue`, `is:pr`, `is:open`, `is:closed`, `is:merged`, `is:draft`,
`author:`, `label:`, `assignee:`, `review:`, and free text. `Start` opens one
DSH session through the Host Session API, so the session runs the normal agent
loop with the profile's model and permissions.

A repository that fails to load never hides the rows of a healthy repository. The
banner names each failed project with a classified reason and a concrete next
step, for example `ModUI failed to load · No GitHub remote` with
`Add a GitHub remote to the project`. It shows three rows at a time and folds
the rest into `View all N`. Every row retries only its own repository. Clicking
a project name opens the Projects tab and highlights that row. The raw gh or git
error stays in the Host log.

### Project root and worktrees

The gear button opens Task Watch settings as a right-side panel. The project
root is where a missing checkout is cloned. Its default is the DSH default
workspace (`<Documents>/deepseek-harness/default-workspace`), and the panel shows
that default, the configured value, and the effective path, with a restore
action. The path is validated before saving: absolute, a real directory,
writable (probed by writing and removing a temporary file), and creatable on
request. A missing directory offers `Create directory`. Saving keeps the panel
open so the new effective path and the success state are visible immediately;
the setting is persisted to `<DSH_HOME>/task-dashboard/watch.json` and survives a
restart.

A claim prepares work before it starts a session:

- an existing checkout is fetched;
- a missing checkout is cloned with `gh repo clone` into
  `<projectRoot>/<repo-name>`;
- the session runs in `<repo>/.agents/worktrees/<task-id>` on a stable branch:
  `feat/issue-<n>`, `review/pr-<n>`, `fix/pr-<n>`, or `feat/pr-<n>`.

A directory that is not a git repository is never overwritten. If it already is
the same repository it is reused, so repeated claims are idempotent.

### Auto-claim

Auto-claim is off by default and switched per repository in the `Projects` tab.
When it is on, a newly opened issue starts one DSH session automatically. The
first load of a repository records its current issues, so enabling the switch
never releases a backlog. Every automated start is recorded in
`<DSH_HOME>/task-dashboard/watch.json` and listed under the `Projects` tab with its
repository, issue, trigger, and session.

The plugin never merges anything, and the claim prompt tells the session not to
merge either.

### Configure LM summaries

Task Dashboard does not need a new API key or a separate model service. It uses the model capability already available in the DSH profile:

1. The target session's latest `request/header` route.
2. `agentDefaultModel` from the profile.
3. Any live session's latest route.

No vendor, model name, or key is hardcoded. If no route can be prepared, the card shows a failed summary with a retry button. Rule-built text is never presented as an LM summary.

Summaries are stored in `<DSH_HOME>/task-dashboard/summaries.json`, capped at 200 sessions. The plugin never appends to a session log.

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
- Summaries are stored in `<DSH_HOME>/task-dashboard/summaries.json`, capped at 200 sessions, with an atomic write. No logs, prompts, or transcripts are stored there.
- The plugin never appends to a session log.
- Task Watch reads GitHub through the `gh` CLI. The plugin stores no GitHub
  credential and no GitHub payload.
- The watched repositories, the seen-issue watermark, and the claim audit live in
  `<DSH_HOME>/task-dashboard/watch.json`, with an atomic write.
- Auto-claim is opt-in per repository, needs an existing local checkout, and is
  audited. No code path in the plugin merges a pull request.

## Screenshots

| Chinese | English |
| --- | --- |
| ![Chinese board](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh.png) | ![English board](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-en.png) |
| ![Expanded summary](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh-expanded.png) | ![Expanded summary in English](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-en-expanded.png) |

Search and restart recovery:

![Search by summary](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-zh-search.png)

![Restart recovery](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-restart.png)

Task Watch, with real repositories:

![Task Watch board](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-board.png)

![Task Dashboard list view](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/board-list.png)

![Task Watch issues](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-issues.png)

![Task Watch pull requests](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-prs.png)

![Task Watch projects with all sources connected and the claim audit](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-projects.png)

![Task Watch failure banner with per-project reasons and retry](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-failures.png)

![Task Watch filters](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-filters.png)

![Task Watch with the failed source selected alone](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-disconnected.png)

![Check watched items, before cleanup](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-invalid-before.png)

![After removing the invalid watch](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-invalid-after.png)

![Project root settings panel](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-settings.png)

![A saved project root and the effective path](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-settings-saved.png)

![Prepared issue worktree](https://raw.githubusercontent.com/tzzs/dsh-task-dashboard/main/docs/screenshots/watch-worktrees.png)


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

- [Architecture](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/ARCHITECTURE.md)
- [Event and wire contract](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/EVENT-CONTRACT.md)
- [Task Watch spec](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/WATCH-SPEC.md)
- [Manual acceptance](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/MANUAL-ACCEPTANCE.md)
- [Test results](https://github.com/tzzs/dsh-task-dashboard/blob/main/docs/TEST-RESULTS.md)

## Known limits

- Subagent sessions are not board tasks.
- Cold restore is capped at the 50 most recent persisted sessions.
- A very long log is restored from its tail and marked as incomplete history.
- Archived sessions are ended through the workspace archive set and archive events.
- Summary quality depends on the bounded facts. Low confidence is surfaced rather than hidden.
- The routes require the DSH Connection service; a profile without it does not load the plugin.
- Task Watch reads the last 30 issues and 30 pull requests of a watched
  repository, and refreshes every 3 minutes by default.
- GitHub answers GraphQL calls with a shared point budget. The plugin reads the
  remaining points before a refresh and waits for the reset instead of burning
  the account into a secondary limit.
- Auto-claim needs a local checkout that exists. Without one the start fails
  with `path-missing` and no session is created.

## License

MIT.
