# Manual Acceptance

## Environment

- DSH `0.2.2-rc.5`, Windows 11.
- Isolated DSH home: `E:\workspaces\dsh-task-dashboard\.dsh-test`.
- Profile: `web`, created from the shipped web profile and installed with `@tanzz/dsh-task-dashboard`.
- Plugin path: `E:\workspaces\dsh-task-dashboard`.
- Model route: the profile default, `magpie` / `group/default`. No plugin-specific key or vendor setting.

Install:

```powershell
$env:DSH_HOME = 'E:\workspaces\dsh-task-dashboard\.dsh-test'
dsh plugin --profile web add 'E:\workspaces\dsh-task-dashboard'
dsh --profile web --port 0 --no-open
```

The server prints a tokenized URL. The browser opened it, then the Task Dashboard was selected from the sidebar.

## Sessions used

| Session | How it was produced | Observed state |
| --- | --- | --- |
| Confirm readiness to proceed | Agent called `ask_user_question` and waited for an answer | `执行中` / `Running` |
| Start background bash job | Background job was requested and inherited a sandbox ACL failure | `需要关注` / `Needs attention` |
| Ask User About Report Continuation | An earlier ask-user turn was orphaned by a DSH restart | `需要关注` / `Needs attention`, `Turn 1 被中断` |
| Start background PowerShell sleep job | A 900 second pwsh background job was started with `danger-full-access`; the turn ended immediately | `后台执行` / `Background` |
| Run background sleep command | Earlier 180 and 600 second pwsh jobs completed | `可继续` / `Ready to continue` |
| Run sleep 120 in foreground | Foreground pwsh sleep completed and the agent replied | `可继续` / `Ready to continue` |
| Confirm continuing the long report | A turn was stopped while the model was streaming an essay | `已结束` / `Ended` |

Two empty sessions were also present after the restart. They show the empty-session state and the generate-summary action.

The environment's workspace sandbox could not apply its Windows ACL grant on the OneDrive-backed workspace. Jobs that needed file access therefore failed before execution. The failed job was kept as a real attention case. Background jobs that needed to run were approved once with `danger-full-access`, which is the host's documented escalation. This is an environment constraint, not a plugin behavior.

## Acceptance checklist

| Item | Result | Evidence |
| --- | --- | --- |
| 1. Plugin loads | Pass | Sidebar entry `任务` appeared, main panel rendered |
| 2. Sidebar and main panel visible | Pass | `docs/screenshots/board-zh.png` |
| 3. Three sessions show the correct state | Pass | Five sessions, one per column in `docs/screenshots/board-zh.png` |
| 4. LM summary is really generated | Pass | Real model output was persisted in the isolated test home during the run and is visible in every card. The test home was removed after acceptance to avoid retaining a credential copy. |
| 5. Summary describes action, progress, risk, next step | Pass | `docs/screenshots/board-zh-expanded.png` and `board-en-expanded.png` |
| 6. Normal events do not cause a request storm | Pass | Scheduler batching, 25 s debounce, 6-event threshold, global cap of 2; covered by scheduler tests |
| 7. Old summary stays visible during a new request | Pass | Observed during a manual retry on the background card; the old summary stayed visible while the new one was generated. Client and scheduler tests also cover it. |
| 8. Failure has an explicit state and retry | Pass | The background card showed `生成失败` with the previous summary retained. The visible retry button produced a successful summary, shown in the final screenshots. |
| 9. Turn ended with a running job is not called complete | Pass | `后台执行` card in `docs/screenshots/board-zh.png`; job had `settled: false` |
| 10. Clicking a card opens the session | Pass | `打开会话` navigated to the matching chat |
| 11. Search matches summary content | Pass | Search `sandbox ACL` showed 1 of 5 tasks, `docs/screenshots/board-zh-search.png` |
| 12. Restart restores reasonable state | Pass | Restart kept five cards and their summaries, marked them `Restored`, and marked the interrupted turn as attention, `docs/screenshots/board-restart.png` |
| 13. No secrets or full tool outputs on the page | Pass | Redaction tests, bounded tool summaries, no full logs sent |
| 14. Chinese and English both work | Pass | `docs/screenshots/board-zh.png`, `board-en.png` |
| 15. Screenshots saved | Pass | `docs/screenshots/` |

## Screenshots

- `docs/screenshots/board-zh.png`: five columns, one card per state, Chinese UI.
- `docs/screenshots/board-zh-expanded.png`: expanded summary detail, Chinese UI.
- `docs/screenshots/board-zh-search.png`: search across summary content.
- `docs/screenshots/board-en.png`: five columns, English UI.
- `docs/screenshots/board-en-expanded.png`: expanded summary detail, English UI.
- `docs/screenshots/board-restart.png`: state after a full DSH restart, restored summaries and interrupted turn.

## Automated tests

Windows native:

```powershell
npm test
```

Result: 133 tests, 133 passed, 0 failed. Client tests ran in this run.

WSL Ubuntu 24.04:

```bash
npm test
```

Result: see `docs/TEST-RESULTS.md` for the final command output summary.

## Post-fix verification

On 2026-11-29 the local desktop profile showed repeated summary failures. A temporary, redacted diagnostic sink recorded 14 failures. Every one stopped in the `parse` phase with `finishKind: max-tokens`; visible output ranged from 0 to 437 characters. The summary request had only 600 output tokens, so reasoning consumed the budget before a complete JSON object arrived. The scheduler also retried a failed active session every few seconds.

The fix raises the output budget to 2000 tokens, selects the least advertised reasoning effort, adds a 20 second minimum interval between automatic refreshes, and adds a 60 second failure backoff. Manual retry bypasses both delays. The temporary sink was removed after diagnosis.

Live verification in the same desktop profile produced two consecutive automatic summaries during one active turn, at about 19:03:58 and 19:04:24. After the fix, the diagnostic run recorded no `parse` or `max-tokens` failures. The only recorded abort was the expected cancellation from reloading the plugin while a request was in flight.

## Notes and known limits

- The Task Dashboard does not treat a missing job settlement as completion. The attention card from the sandbox failure is the intended behavior for an explicit job failure.
- The task board never writes to a session log. Summaries live in the plugin-owned JSON file.
- The interrupted session after the restart shows `Turn 1 was interrupted`, which is the correct attention state for a crash-orphaned turn.
- The empty session created by opening the app has no summary until the user asks for one or sends a turn. This is intentional; no automatic summary storm on restore.

---

## Task Watch acceptance (2026-11-29)

### Environment

- DSH `0.2.2-rc.5`, Windows 11.
- Profile: `web-accept`, a copy of the shipped web profile with
  `@tanzz/dsh-task-dashboard` linked from `E:\workspaces\dsh-task-dashboard`.
- The profile used the real DSH home, so the board rendered the real sessions
  already present on the machine. No test session logs were copied.
- `gh` was authenticated as the repository owner. The plugin invoked only
  `gh api user`, `gh issue list`, `gh pr list`, and `gh api rate_limit`.
- The acceptance run watched real repositories and used real rows:

| Repository | Local path | Data |
| --- | --- | --- |
| `tzzs/dsh-task-dashboard` | `E:\workspaces\dsh-task-dashboard` | open PRs #11 and #12, merged PRs |
| `tzzs/dsh-git-workspace` | `E:\workspaces\dsh-git` | open issue #2 and its PR history |
| `tzzs/agentx` | `E:\workspaces\opencode-adapter` | closed issue #15 and the recent PR history |
| `tzzs/no-such-repo-for-task-watch` | empty | intentional `repo-not-found` state for the disconnected evidence |

### Checklist

| Item | Result | Evidence |
| --- | --- | --- |
| 1. The plugin loads in a real DSH profile | Pass | The `任务` sidebar entry appeared and the main panel rendered. |
| 2. The two-module structure works | Pass | The top bar switches between `任务看板` and `任务监听`. |
| 3. The board keeps its five columns and gains a list view | Pass | `docs/screenshots/watch-board.png`, `docs/screenshots/board-list.png` |
| 4. The project picker searches, shows the host path, and marks a failed source red | Pass | `docs/screenshots/watch-project-picker.png` |
| 5. Real issue data loads and the issue row shows Issue / PR / Task | Pass | `docs/screenshots/watch-issues.png` |
| 6. Real PR data includes reviewers, checks, merge state, and Start | Pass | `docs/screenshots/watch-prs.png` |
| 7. Projects aggregate counts, running tasks, connection state, auto-claim, and the claim audit | Pass | `docs/screenshots/watch-projects.png` (three real repositories, claim audit row) |
| 8. Filters open and the PR Show value filters the rows | Pass | `docs/screenshots/watch-filters.png`; the regression test renders the panel and applies its emitted value. |
| 9. One failed repository does not hide healthy repositories | Pass | `docs/screenshots/watch-projects.png` shows all three healthy repositories with no banner. `docs/screenshots/watch-failures.png` shows `4 / 7 个项目加载失败` while all healthy rows stay rendered. |
| 9b. The failure banner names the project, classifies the reason, gives the next step, folds after three, and retries one repository | Pass | `docs/screenshots/watch-failures.png`: `ModUI` → `未找到 GitHub remote` → `在项目里添加 GitHub remote`; `tzzs.github.io` → `未连接 host` → `去设置里检查仓库连接`; `PodsLink` → `未连接 host`; the fourth failure is folded into `查看全部 4 条`. The 404 repo is classified as `仓库不存在` in `watch-invalid-before.png`, not as auth. `docs/screenshots/watch-disconnected.png`: only `ModUI` selected, `1 / 1 个项目加载失败`, its row highlighted after clicking the banner name, and a per-row Retry. |
| 9c. Invalid watched items can be found and removed without touching healthy repositories | Pass | `docs/screenshots/watch-invalid-before.png`: `检查无效项` finds `no-such-repo-for-task-watch` as `仓库不存在` with a `移除` action; `docs/screenshots/watch-invalid-after.png`: after removal the banner is gone, the invalid panel is empty, and the three healthy repositories remain connected. |
| 10. Start uses the DSH orchestration entry | Pass | `Start` on PR #12 returned `session-6dda5b9b-768b-471c-b125-32ad89cf9231`; the reducer showed `turn 1 running`, and the session-title plugin derived `Review SVG status icon PR #12`. |
| 11. Auto-claim is off by default and never releases a backlog | Pass | The repository records persisted with `autoClaim: false`; the first successful load baselines the issues, and enabling the switch before a successful load is covered by a regression test. |
| 12. A claim is auditable even when its prompt fails | Pass | The Host returns the created session on a prompt failure and records it in `watch.json`; covered by a regression test. |
| 13. No merge path exists | Pass | The plugin invokes no merge operation; the claim prompt explicitly forbids merging. |
| 14. gh quota exhaustion is named and waits for the reset | Pass | The live run reached GitHub's shared GraphQL limit; the plugin showed `rate-limited` instead of failing silently. Calls are serialized and the remaining points are read before a refresh. |
| 15. Project root settings show the DSH default, validate, create, and reset | Pass | `docs/screenshots/watch-settings.png`: the default is `C:\Users\itanz\OneDrive\文档\deepseek-harness\default-workspace`, the effective path is visible, and the reset action is present. The dialog was opened from the gear button in the real DSH web profile. |
| 16. Claim preparation fetches an existing checkout and creates a stable worktree | Pass | `docs/screenshots/watch-worktrees.png`: `git worktree list` shows `E:/workspaces/dsh-git/.agents/worktrees/issue-2` on `feat/issue-2`. The same `prepare` entry is used by manual Start and auto-claim; auto-claim coverage is in the test suite because no new GitHub issue was created during acceptance. |

### Probe sessions

The acceptance run created two DSH sessions through the watch actions:

- The first probe was started before the claim path used the Host Session API and
  failed with `no provider/model`. The fix is `sessionController.create` plus
  `sessionController.prompt`, which uses the profile's normal model and
  permission assembly.
- The PR #12 probe reached `running` with turn 1 and then hit the known Windows
  sandbox ACL limitation while listing the checkout. The reducer correctly
  reported the failed background job as `attention`. No repository file was
  changed by the probe.

### Screenshot set

- `docs/screenshots/watch-board.png`: the five-column board with real sessions.
- `docs/screenshots/board-list.png`: the board list with state, title, source,
  one-line summary, state, and update time.
- `docs/screenshots/watch-issues.png`: the Issues list with real issue #2 and the
  issue / PR / task state chain.
- `docs/screenshots/watch-prs.png`: the PRs list with real checks and merge
  state.
- `docs/screenshots/watch-projects.png`: all sources connected. The Projects
  list shows per-row Issue / PR / running-task counts, connection state,
  auto-claim switches, and the claim audit.
- `docs/screenshots/watch-failures.png`: four failed sources with classified
  reasons, next steps, per-row Retry, and the folded `查看全部 4 条` action.
- `docs/screenshots/watch-filters.png`: the Filters popover.
- `docs/screenshots/watch-project-picker.png`: the searchable project picker
  with host paths and red failure reasons.
- `docs/screenshots/watch-disconnected.png`: only the failed `ModUI` source
  selected, its banner row and project row highlighted, with a per-row Retry.
- `docs/screenshots/watch-invalid-before.png`: the self-check lists the 404
  repository as `仓库不存在` with a Remove action.
- `docs/screenshots/watch-invalid-after.png`: the same page after removal, with
  no failure banner and three connected repositories.
- `docs/screenshots/watch-settings.png`: the project-root settings dialog with
  the DSH default, effective path, reset, and save actions.
- `docs/screenshots/watch-worktrees.png`: the prepared `issue-2` worktree on
  `feat/issue-2` in the real `dsh-git` checkout.
- `docs/screenshots/desktop-sidebar.png`: the restarted DSH desktop app with
  the Task sidebar entry and the board.

### Screenshot checksums (MD5)

Every acceptance screenshot is a distinct capture. `watch-projects.png` and
`watch-disconnected.png` are different states, not copies.

| File | MD5 | State |
| --- | --- | --- |
| `watch-board.png` | `1a57219f4233f3f64e98a0711b34d2b2` | Five-column board with real sessions |
| `board-list.png` | `6a61e2a352a9cf2db3c802eb01e25e0e` | Board list view |
| `watch-issues.png` | `e1aa29e53ee7c7ebef187a6b7a3196f2` | Issues list and state chain, all sources connected |
| `watch-prs.png` | `114adda5fa4f32a55405decbbe330422` | PRs list with checks and merge state, all sources connected |
| `watch-projects.png` | `7da25a157a77d7c8deef27ed9a5fa9fa` | Projects list, all sources connected, with claim audit |
| `watch-failures.png` | `246a3ac1419adc4cab95ef9b323995d6` | Four failures with reasons, next steps, per-row Retry, folded fourth |
| `watch-filters.png` | `1bf0c8cf9b10a141d155e3022735b0b2` | Filters popover |
| `watch-project-picker.png` | `27ba2aebf2015964f6fa1df586c06fc3` | Project picker with red failure reasons |
| `watch-disconnected.png` | `f3b0f3baeb2575ae3188809137ed2712` | One failed source selected, row highlighted, per-row Retry |
| `watch-invalid-before.png` | `5f2b5c10da967c4f91d14c52c55c6dba` | Self-check lists the 404 watch as 仓库不存在, with Remove |
| `watch-invalid-after.png` | `5700ddae9081983546ca5da3a1a0f374` | After removal: no banner, three connected repositories |
| `watch-settings.png` | `04a0d91955efb5f2edaa4f4046d22edc` | Project-root settings with the DSH default |
| `watch-worktrees.png` | `6a7e29d6a851e56666bbf3f603ef2312` | `issue-2` worktree on `feat/issue-2` |
| `desktop-sidebar.png` | `679dd5289db030b594d1ebf59753303e` | Desktop DSH sidebar entry |

### Source of the stray watch entry

The `no-such-repo-for-task-watch` entry came from the acceptance run itself: it
was added to demonstrate the failure state and persisted in
`<DSH_HOME>/task-dashboard/watch.json`. No code default or test fixture seeds it.
Several acceptance processes from earlier runs were still alive, each had loaded
the four-repository list, and their periodic refresh wrote the stale list back
after the file was cleaned. The running desktop app did the same. The final
cleanup stopped every acceptance server and the desktop app, removed the entry
through the watch store, and restarted the app; it now shows exactly the three
healthy repositories.

The test suite cannot repeat this: the watch store refuses the default DSH home
when it detects the Node test runner without an isolated `DSH_HOME`, and a
regression test asserts a temp store leaves a DSH_HOME watch file byte-identical.
A full `npm test` run leaves the real `watch.json` MD5 unchanged.

### Desktop profile install (final step)

The local desktop profile at `~/.dsh/profiles/desktop/package.json` already
carried the link and the bundle entry:

```json
"dependencies": { "@tanzz/dsh-task-dashboard": "link:E:/workspaces/dsh-task-dashboard" }
"dsh": { "profile": { "bundles": [ ..., "@tanzz/dsh-task-dashboard" ] } }
```

The link resolves through the DSH-managed pnpm 11 install, and the desktop app
was restarted. The sidebar shows the `任务` entry, and the panel renders the
board with 50 real sessions, the `任务看板 / 任务监听` switch, the project
picker, and the connection summary.

The local `pnpm` on PATH is 10.25.0 while the profile was installed by
`pnpm@11.28.5`; running `pnpm install` with 10.25 tries to remove and rebuild
`node_modules` and aborts without a TTY. The existing installation is valid and
the plugin loads, so the app was restarted against it instead of rebuilding the
profile with a mismatched pnpm.

![Desktop sidebar and Task Dashboard](screenshots/desktop-sidebar.png)
