# Test Results

## Windows 11 native

Node `v24.19.0`, npm `11.17.0`.

```powershell
cd E:\workspaces\dsh-task-dashboard-tb-ui
npm run typecheck
npm test
npm run test:client
npm run check
npm run release:check
npm run package:check
```

Results:

- `npm run typecheck`: 54 files, no syntax errors.
- `npm test`: `282` tests, `282` passed, `0` failed.
- `npm run test:client`: `51` tests, `51` passed, `0` failed. The client tests load the shipped `client.js` in a Node VM with a fake module loader, React, fetch, and EventSource.
- `npm run check`: typecheck plus `282` tests, all passed.
- `npm run release:check`: release manifest, lockfile, package metadata, and packed file whitelist are consistent.
- `npm run package:check`: npm pack contents are clean.

## WSL Ubuntu 24.04.4 LTS

Kernel `6.18.33.2-microsoft-standard-WSL2`, Node `v22.23.5`.

```bash
export PATH="$HOME/.local/node/bin:$PATH"
cd /mnt/e/workspaces/dsh-task-dashboard-tb-ui
npm test
```

Result: `282` tests, `282` passed, `0` failed.

The first WSL run exposed one test that assumed Windows path semantics for `DSH_HOME`. The product code was correct; the assertion was not portable. The test now resolves the configured path with `node:path` on the host platform. The rerun above is the fixed result.

## Release packaging

`npm pack --dry-run` produces a 33-file tarball of about 105.5 kB. It contains `index.js`, `client.js`, `lib/`, `locale/`, `icon.svg`, `cordis.patch.yml`, both READMEs, `LICENSE`, `CHANGELOG.md`, and `package.json`. It contains no tests, docs, scripts, workflows, screenshots, or local state. `npm publish --dry-run --access public` completed against the local npm registry configuration; the real publish needs the `NPM_TOKEN` secret.

## What the suite covers

- Reducer: turn start and end, current tool, todo counts, job registration and settlement in both orders, missing settlement, duplicates, sequence gaps, failures and blocks, cancellation, empty sessions, title fallback (session title, first user message, then id), freshness.
- Summary service: prompt inputs, route fallback, strict JSON, missing fields, invalid JSON, timeout, cancellation, provider errors, incomplete streams, secrets, truncation, confidence, 2000-token output budget, and least-effort reasoning selection.
- Scheduler: immediate and debounced triggers, active-session refresh, one in-flight request per session, dirty re-runs, minimum interval, failure backoff, manual retry bypass, global concurrency, disposal, cancellation, timeout, status transitions.
- Store: upsert and patch deltas, separate summary deltas, persisted summary seeding, plugin-record fold, disposal, restore truncation, first-message folding, subagent exclusion, ordering.
- Persistence: atomic writes, corrupt files, record cap, removal, redaction, environment paths.
- HTTP and SSE: state, request fence, method checks, body limits, summary validation, snapshot and delta frames, reconnect, client cap, heartbeat, broken-client isolation.
- Client: five columns, custom SVG state and Todo icons with decorative accessibility, search across all required fields, summary states, old-summary retention, manual retry, open-session wiring, locale parity, theme variables, long text.
- Client settings dialog: configured value vs. DSH default, placeholder and default-path fill, restore and save payloads, every host error code to a specific message, create-only-on-path-missing, the saved note in place, save disabled until the value changes, aria-modal with a scrim, the Escape close, and the Tab trap.
- Client grouping: state, source, and repository groups with counts and fixed ordering; grouping mode and collapsed keys persist through a fake storage; corrupt storage reads as empty; `none` returns the five-column board.
- Task Watch parse: issue and PR normalization, check rollups, reviewer states, merge states, closing references, redaction, bounds, and stable gh error codes.
- Task Watch query: the entity, state, draft, people, label, and free-text grammar, `@me` resolution, and the structured filters for both lists.
- Task Watch store: atomic writes, corrupt files, repository caps, the seen-issue watermark, the claim audit, cross-instance read-merge-write, and a rejected write that leaves memory unchanged.
- Task Watch gh runner: argument shape, serialized calls with spacing, sequential issue and PR reads, one stable error code, and the GraphQL quota probe.
- Task Watch service: per-repository cache, failure isolation, retry of one repository, auto-claim baseline, auto-claim on and off, the claim backoff, live-session reuse, the claim audit, and the low-quota gate.
- Task Watch claim: the Host Session API path with `create` plus `prompt`, the Agent registry fallback with the default model route, and the explicit failures.
- Task Watch client: query grammar parity, filters, the issue and PR state chains, project aggregates, the board source badge, project filtering, the row renderers, the watch routes, the filters-panel value mapping, and the Host error code on a rejected action.
- Task Watch failure banner: failure-code classification including 404 versus 401/403 and rate limits, GitHub remote parsing, the local checkout probe (missing path, missing git, no remote, remote mismatch), three healthy repositories plus one failure, a retry that touches only the failed repository, the folded banner, per-row retry and focus actions, project-row highlight, the expandable raw reason for unknown failures, and every reason and next-step string in both languages.
- Task Watch project root and worktrees: absolute/relative/missing/file/unwritable path validation, explicit directory creation, the DSH default workspace leaf, settings persistence and reset, existing checkout fetch, missing checkout clone through gh, idempotent clone reuse, non-git and wrong-origin conflicts, stable issue/PR worktree and branch names, worktree reuse and conflict, prepared worktree passed to the session with the checkout path saved, auto-claim using the prepared worktree, and preparation failures blocking the claim.
- Task Watch cleanup: the verify route lists only invalid watches (404, no remote, unreachable host) and skips healthy, limited, and rate-limited entries; the invalid-items panel lists the reason and removes one item; a temp store leaves a DSH_HOME watch file byte-identical; the store refuses the real DSH home under the test runner.
- Task Watch regression coverage from the pre-merge review: a store write that lands before init cannot wipe the repository list, enabling auto-claim before the first successful load cannot release the backlog, two concurrent starts share one session, a watermark write failure keeps the fetched rows, a failed repository save is reported, a prompt failure keeps its session in the audit, and the timed refresh is cleared on dispose.
- Host: route registration, live session ingest, event forwarding, archive events, cleanup.
- Release metadata: package scope, lockfile, bundle patch, and client id stay on `@tanzz`.
- Regression coverage for the pre-merge review: JSON-quoted, Basic, CLI, and AWS-style secrets; cancelled summary terminal status; disposed mid-turn; archive state; summary record sequence guard; resolved last-error clearing; manual regeneration; stale-summary hint; refresh-vs-SSE merge; SSE buffer cap; truncated-prefix title and goal.
- Regression coverage for the summary failure fix: 14 real failures all ended in `parse` with `finishKind: max-tokens`; the suite now pins the 2000-token budget, least-effort selection, 20 second active refresh interval, 60 second failure backoff, and manual retry bypass.

## Not automated

The real DSH manual acceptance is documented in [MANUAL-ACCEPTANCE.md](MANUAL-ACCEPTANCE.md). It covers a live DSH web profile, multiple real sessions across all five states, real LM summaries, Chinese and English UI, search, and restart recovery. The screenshots in `docs/screenshots/` are from that run.
