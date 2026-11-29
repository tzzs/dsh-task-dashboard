# Manual Acceptance

## Environment

- DSH `0.2.2-rc.5`, Windows 11.
- Isolated DSH home: `E:\workspaces\dsh-task-board\.dsh-test`.
- Profile: `web`, created from the shipped web profile and installed with `@tanzz/dsh-task-board`.
- Plugin path: `E:\workspaces\dsh-task-board`.
- Model route: the profile default, `magpie` / `group/default`. No plugin-specific key or vendor setting.

Install:

```powershell
$env:DSH_HOME = 'E:\workspaces\dsh-task-board\.dsh-test'
dsh plugin --profile web add 'E:\workspaces\dsh-task-board'
dsh --profile web --port 0 --no-open
```

The server prints a tokenized URL. The browser opened it, then the Task Board was selected from the sidebar.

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

- The Task Board does not treat a missing job settlement as completion. The attention card from the sandbox failure is the intended behavior for an explicit job failure.
- The task board never writes to a session log. Summaries live in the plugin-owned JSON file.
- The interrupted session after the restart shows `Turn 1 was interrupted`, which is the correct attention state for a crash-orphaned turn.
- The empty session created by opening the app has no summary until the user asks for one or sends a turn. This is intentional; no automatic summary storm on restore.
