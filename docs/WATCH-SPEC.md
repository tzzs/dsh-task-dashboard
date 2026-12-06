# Task Watch Spec

Task Watch is the second module of the Task Dashboard bundle. Task Dashboard answers
"what is every DSH session doing right now"; Task Watch answers "what is GitHub
asking for, and which of those asks already became DSH work".

## 1. Module layout

The page has one top-level switch with two modules.

| Module | Content |
| --- | --- |
| Task Dashboard | The existing five-column board plus a board/list view switch. |
| Task Watch | Three pure lists: Issues, PRs, Projects. No board columns. |

The top bar carries the module switch on the left. On the right it carries the
project picker and the connection summary.

### Project picker

- Searchable list of watched repositories.
- Each row shows an icon, the repository name, and its host path
  (`Local Windows · E:\workspaces\demo`).
- Every row is checkable; a project set filters all three lists.
- `All projects` sits on top and selects or clears the whole set.
- A repository whose last load failed is marked in red and shows the error.
- The footer opens the add-repository dialog.

### Connection summary

- `GitHub · Connected · N projects` when every source loaded.
- `N sources disconnected · N projects` when at least one repository failed.
- `GitHub · Disconnected` when the gh CLI itself is unusable.

## 2. Watch lists

### Issues

| Column | Content |
| --- | --- |
| ID | `#number` |
| Title | Title plus `owner/name · author · labels` context |
| Issue | Open or Closed |
| PR | The pull request that closes the issue, with its check summary |
| Task | The DSH task state of the session started for this issue |
| Updated | Relative update time |
| Actions | `Start`, or `Open session` when a live task exists |

### PRs

| Column | Content |
| --- | --- |
| ID | `#number` |
| Title | Title, PR state, draft marker, linked issue, `owner/name · author · labels` |
| REVIEWERS | Latest review state per reviewer, pending requests included |
| CHECKS | Pass, fail, pending, or none, with the passing/total count |
| MERGE | Ready, conflicts, blocked, draft, behind, checks failing, or unknown |
| Task | The DSH task state of the session started for this pull request |
| Updated | Relative update time |
| START | Menu: start task, review PR, continue PR |

### Projects

| Column | Content |
| --- | --- |
| Project | Icon, name, host path, remove action |
| Issues | Open / total |
| PRs | Open / total |
| Running tasks | Sessions of this repository in a running or background state |
| Connection | Connected, connecting, or the failure code with a retry action |
| Auto-claim | The per-repository auto-claim switch |

### Filters and query

The toolbar holds a `Filters` popover, the query box, and the refresh button.

Issues filters: `State` (Open / Closed / Any), `Preset` (Open / Assigned to me),
and `Author`, `Label`, `Assignee`.

PR filters: `Status` (Open / Merged / Closed / All), `Show` (Everyone / Review
requested / Authored by me), `Draft only`, and `Author`, `Label`, `Review from`,
`Assignee`.

The query box understands `is:issue`, `is:pr`, `is:open`, `is:closed`,
`is:merged`, `is:draft`, `author:`, `label:`, `assignee:`, `review:`, and free
text. `author:@me` and `assignee:@me` resolve to the signed-in GitHub account.
An `is:pr` or `is:issue` atom also switches the active list, so
`is:pr is:open` works from either tab. Structured filters and the query are
ANDed.

### Loading and failure

- A first load shows skeleton rows.
- A failed repository never removes the rows of a healthy one.
- The banner above the list names each failed project, the classified reason,
  and a concrete next step. It shows at most three rows, then offers
  `View all N` / `查看全部 N 条`.
- Reasons are classified, never raw errors: `Host not connected` /
  `未连接 host`, `No GitHub remote` / `未找到 GitHub remote`,
  `Repository not found` / `仓库不存在` (404), `gh has no permission` /
  `gh 无访问权限` (401/403), `gh not signed in or credentials expired` /
  `gh 未登录或凭据失效`, `gh CLI not found` / `找不到 gh CLI`,
  `Network timeout` / `网络超时`, `API rate limit` / `API 限流`, and
  `Unknown error` / `未知错误`. Each carries an actionable hint such as
  `Run gh auth login again` or `Check the repository name, or remove this watch`.
  An unknown failure can expand its raw, redacted reason; the UI never shows a
  stack.
- Every failed row has its own Retry. It re-runs only that repository: the local
  checkout probe and its gh read.
- Clicking a project name in the banner switches to the Projects tab and
  highlights that row.
- The raw gh stderr or local probe detail stays in the Host log, redacted and
  bounded; the browser receives only a bounded one-line reason for `unknown`.
- `Check watched items` / `检查无效项` in the Projects toolbar and the project
  picker runs a local-checkout and GitHub-existence check. It lists only
  invalid entries (`repo-not-found`, `no-remote`, `host-disconnected`) and
  offers a per-row Remove. It never deletes a healthy repository and never
  changes the watch file until the user removes an item.
- The Projects tab lists every repository with its own retry and reason.

## 3. State chain

One issue or pull request can show three states at once.

| Layer | Source | Values |
| --- | --- | --- |
| Issue | gh issue state | open, closed |
| PR | gh PR state and rollup | none, open, merged, closed, draft |
| Task | The DSH session reducer | running, attention, background, continuable, ended |

The task layer is the same reducer the Task Dashboard uses, so a session that needs
attention is red in the watch list too. The link between a GitHub item and a
session is the claim record.

## 4. Data source

- `gh` CLI only. The plugin never calls the GitHub API directly and never stores
  a credential.
- Issues: `gh issue list --state all`.
- Pull requests: `gh pr list --state all` with reviewers, check rollups,
  mergeability, closing references, and update time.
- One cache per repository. A failed repository keeps its last good rows.
- Automatic refresh every 3 minutes, manual refresh on demand, and a per
  repository retry for one failure.
- gh calls are serialized with a minimum spacing, and the remaining GraphQL
  points are read before a refresh cycle. A low budget waits for the reset
  instead of burning the account into a secondary limit.
- The watched repository list, the seen-issue watermark, and the claim audit
  live in `<DSH_HOME>/task-dashboard/watch.json`.
- Tests use temporary store files. The store refuses the default DSH home when
  it detects the Node test runner and no isolated `DSH_HOME`, so a test cannot
  write the real configuration.

## 5. Checkout and worktree

Before a claim starts a session, Task Watch prepares a deterministic checkout.

- The project root setting is the parent directory for automatic clones. Its
  default is the existing DSH default workspace path
  (`<Documents>/deepseek-harness/default-workspace`), read from the Workspace
  registry, not a new directory invented by the plugin. The settings dialog
  shows the configured value and the effective path, offers the default as the
  input placeholder with a one-click fill, and can restore the default.
- The path is validated before it is stored: it must be absolute, a directory,
  writable, and free of control characters. A missing directory is reported and
  can be created explicitly; a file, a relative path, or a denied write is an
  explicit error.
- If the watched checkout exists, it is fetched, never cloned.
- If it is missing, `gh repo clone` clones into `<projectRoot>/<repo-name>`.
  Clone uses the existing gh login; no token enters the URL or the log. If the
  destination already is the same GitHub repository, it is reused. A non-git
  directory, a different origin, or another clone failure is an explicit
  conflict: the plugin never overwrites it.
- The worktree lives at `<repo>/.agents/worktrees/<task-id>` and the branch is
  stable:
  - issue: `issue-<n>` / `feat/issue-<n>`
  - PR review: `pr-<n>-review` / `review/pr-<n>`
  - PR fix: `pr-<n>-fix` / `fix/pr-<n>`
  - PR work: `pr-<n>` / `feat/pr-<n>`
- A worktree that is already registered for the same branch is reused. A
  directory that is not that worktree is a conflict.

## 6. Auto-claim

- Off by default, per repository, switchable from the Projects tab.
- The first successful load of a repository baselines its current issues, so
  enabling auto-claim never releases a backlog.
- After that, a newly opened issue starts one DSH session through the Host
  Session API (`sessionController.create` plus `sessionController.prompt`).
  The plugin never runs its own agent loop.
- The session prompt names the issue, the repository, the checkout, and the
  URL, and it forbids merging. The plugin itself never merges anything.
- Every successful claim is audited in `<DSH_HOME>/task-dashboard/watch.json` and
  listed in the Projects tab: which repository and issue, which trigger, and
  which session.
- A failed claim retries after a backoff. A live task is reused instead of
  starting a second session.

## 7. Security

- No merge call exists anywhere in the plugin.
- Auto-claim is opt-in per repository and can be switched off at any time.
- Clones go through `gh repo clone`; no token is written into a URL, a command
  line, or a log.
- A non-git destination, a different origin, or an existing non-worktree
  directory is never overwritten.
- A claim needs an existing local checkout; without one the start fails with
  `path-missing` and nothing is created.
- The audit trail records the issue, the trigger, and the session for every
  automated start.
- Every value that reaches the browser or a prompt is redacted and bounded.
