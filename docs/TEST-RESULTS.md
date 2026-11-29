# Test Results

## Windows 11 native

Node `v24.22.3`, npm `11.17.0`.

```powershell
cd E:\workspaces\dsh-task-board
npm ci
npm run typecheck
npm test
npm run test:client
npm run check
npm run release:check
npm run package:check
```

Results:

- `npm run typecheck`: 32 files, no syntax errors.
- `npm test`: `133` tests, `133` passed, `0` failed.
- `npm run test:client`: `20` tests, `20` passed, `0` failed. The client tests load the shipped `client.js` in a Node VM with a fake module loader, React, fetch, and EventSource.
- `npm run check`: typecheck plus `133` tests, all passed.
- `npm run release:check`: release manifest, lockfile, package metadata, and packed file whitelist are consistent.
- `npm run package:check`: npm pack contents are clean.

## WSL Ubuntu 24.04.4 LTS

Kernel `6.18.33.2-microsoft-standard-WSL2`, Node `v24.22.3`, npm `11.17.0`.

```bash
export PATH="$HOME/.local/node-v24.22.3-linux-x64/bin:$HOME/.local/bin:$PATH"
cd /mnt/e/workspaces/dsh-task-board
npm test
```

Result: `133` tests, `133` passed, `0` failed.

The first WSL run exposed one test that assumed Windows path semantics for `DSH_HOME`. The product code was correct; the assertion was not portable. The test now resolves the configured path with `node:path` on the host platform. The rerun above is the fixed result.

## Release packaging

`npm pack --dry-run` produces a 23-file tarball of about 50.7 kB. It contains `index.js`, `client.js`, `lib/`, `locale/`, `icon.svg`, `cordis.patch.yml`, both READMEs, `LICENSE`, `CHANGELOG.md`, and `package.json`. It contains no tests, docs, scripts, workflows, screenshots, or local state. `npm publish --dry-run --access public` completed against the local npm registry configuration; the real publish needs the `NPM_TOKEN` secret.

## What the suite covers

- Reducer: turn start and end, current tool, todo counts, job registration and settlement in both orders, missing settlement, duplicates, sequence gaps, failures and blocks, cancellation, empty sessions, title fallback, freshness.
- Summary service: prompt inputs, route fallback, strict JSON, missing fields, invalid JSON, timeout, cancellation, provider errors, incomplete streams, secrets, truncation, confidence, 2000-token output budget, and least-effort reasoning selection.
- Scheduler: immediate and debounced triggers, active-session refresh, one in-flight request per session, dirty re-runs, minimum interval, failure backoff, manual retry bypass, global concurrency, disposal, cancellation, timeout, status transitions.
- Store: upsert and patch deltas, separate summary deltas, persisted summary seeding, plugin-record fold, disposal, restore truncation, subagent exclusion, ordering.
- Persistence: atomic writes, corrupt files, record cap, removal, redaction, environment paths.
- HTTP and SSE: state, request fence, method checks, body limits, summary validation, snapshot and delta frames, reconnect, client cap, heartbeat, broken-client isolation.
- Client: five columns, custom SVG state and Todo icons with decorative accessibility, search across all required fields, summary states, old-summary retention, manual retry, open-session wiring, locale parity, theme variables, long text.
- Host: route registration, live session ingest, event forwarding, archive events, cleanup.
- Release metadata: package scope, lockfile, bundle patch, and client id stay on `@tanzz`.
- Regression coverage for the pre-merge review: JSON-quoted, Basic, CLI, and AWS-style secrets; cancelled summary terminal status; disposed mid-turn; archive state; summary record sequence guard; resolved last-error clearing; manual regeneration; stale-summary hint; refresh-vs-SSE merge; SSE buffer cap; truncated-prefix title and goal.
- Regression coverage for the summary failure fix: 14 real failures all ended in `parse` with `finishKind: max-tokens`; the suite now pins the 2000-token budget, least-effort selection, 20 second active refresh interval, 60 second failure backoff, and manual retry bypass.

## Not automated

The real DSH manual acceptance is documented in [MANUAL-ACCEPTANCE.md](MANUAL-ACCEPTANCE.md). It covers a live DSH web profile, multiple real sessions across all five states, real LM summaries, Chinese and English UI, search, and restart recovery. The screenshots in `docs/screenshots/` are from that run.
