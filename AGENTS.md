# Task Dashboard

DSH plugin. Host half: `index.js` + `lib/`. Browser half: `client.js`.
Plain ESM, no runtime dependencies, Node >= 20.

## Commands

- `npm ci` — install.
- `npm run check` — syntax gate, invariants, host tests.
- `npm run test:client` — browser-half tests.
- `npm run release:check`, `npm run package:check` — release metadata and tarball contents.
- CI runs all of them on Node 20/22/24, Linux and Windows.

## Judgement the checks cannot encode

- The reducer owns facts; the client owns every label. Presentation text never enters facts.
- `turn/end` does not settle jobs. A settlement may arrive later, and a job without one is never complete. No completion percentage is ever computed.
- A summary failure keeps the previous summary visible. A rule-built summary never substitutes for an LM one.
- The plugin reads session logs and never appends to them.
- Task Watch reads GitHub through `gh` only. No merge path may exist anywhere; `scripts/check-invariants.mjs` fails the build if one appears.
- GitHub's GraphQL budget is shared. A low budget waits for the reset instead of retrying into a secondary limit.
- State is conveyed by text plus a glyph, never by colour alone.

## Where the contract lives

- Wire shape, state reasons, bounds: `test/wire-contract.test.mjs`.
- Per-module behaviour: the leading comment of each `lib/*.js` file.
- Manual acceptance needs a real DSH profile: `dsh plugin --profile web add .`, then open the Task Dashboard sidebar entry.
