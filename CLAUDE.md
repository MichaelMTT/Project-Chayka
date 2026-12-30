# Project Chayka

An independent hockey management game. Electron, React and TypeScript, no server.

- Read `DEVELOPMENT_STATUS.md` once. Use `docs/TEAM_PLAN.md` for priorities and ownership. Read only the assigned criteria and relevant skills in `.claude/skills`.
- The game is `src/renderer/sim` and `src/renderer/engine`. It must never need Python or a network.
- Rules live once, in `src/renderer/sim/franchise`. Pages only show them.
- Everything is deterministic from the seed. No `Math.random` or clock in rules or engines. Released engines are frozen.
- Run focused tests during development (e.g. `node --test tests/js/friends.test.cjs`). Before committing run `npm run check` (includes typecheck) and `npm run test:js` once on the final integrated change. Add `npm run smoke` for pages, startup or storage. Do not repeat full suites on unchanged code; CI and release gates still apply.
- Never commit credentials, personal paths or `release/`.
- Do not say something works without running it. Name what was not tested.
- End a session with the `chayka-session-handoff` skill.

## Routine code searches (all agents)

- Search tracked source first: `git ls-files` or `rg -n <pattern> src tests scripts packaging docs`; read only relevant line ranges. Keep `rg`'s normal ignore handling enabled. Do not use whole-tree recursive enumeration or bypass ignore rules for routine work.
- Treat `Chayka Assets/` (17,000+ images and roster data), `release/`, `dist/`, `node_modules/`, and `.release-check/` as opaque runtime/build inputs. Exclude them from routine search, file listings, context ingestion, and agent handoffs. Do not enumerate, read, copy, hash, or open individual assets merely to understand code. Keep every asset in place; these are search boundaries, not packaging or runtime exclusions.
- For an assigned asset-specific, updater, import, or packaging issue, consult `docs/ASSETS.md` and the relevant loader or manifest first. Inspect only necessary named files or bounded samples; intentional integrity/packaging checks must still run exactly as designed. Never change existing asset inventory, Git exclusions, build inputs, or verification behavior just to reduce agent context.

## Source map (start here; paths under src/renderer/sim unless stated)

- Trade/contract logic: `franchise/market.mts`, `franchise/pickProjection.mts`, `franchise/conditions.mts`, `franchise/negotiate.mts`, `franchise/clauses.mts`; screens `pages/Transactions.tsx` and `pages/Contracts.tsx`.
- Lines, injury and coaching: `franchise/lines.mts`, `franchise/positions.mts`, `franchise/iceTime.mts`, `franchise/injuries.mts`, `franchise/assistant.mts`; `pages/Roster.tsx`, `pages/IceTime.tsx`, `ui/LineEditor.tsx`.
- Match simulation and replay: `engine/liveEngine.mts`, `engine/registry.mts`, `franchise/replay.mts`, `match/MatchCentre.tsx`, `match/playback.mts`; `src/renderer/engine` for shared rules. Never edit released engines in `engine/frozen`.
- Career and saves: `franchise/create.mts`, `franchise/season.mts`, `franchise/storage.mts`, `franchise/upgrade.mts`, `franchise/backups.mts`, `src/main/chayka-files.cjs`.
- Updater and installer: `src/main/chayka-update.cjs`, `src/main/chayka-github.cjs`, `ui/BetaUpdates.tsx`, `packaging/assets.mjs`, `packaging/package_native.mjs`, `packaging/Installer.cs`, `scripts/release-check.mjs`.
- Presentation: `pages`, `ui`, `match`, `sim.css` and `layout.css`. Tests: `tests/js` (feature-named tests), `tests/electron` (native smoke and interaction), `scripts` (seeded labs and benchmarks).

## Context and test budget

- Capture noisy build/test output in a temporary log outside the checkout; read exit code, test counts, and failing blocks first. Expand only relevant errors; retain full logs for debugging. Do not suppress failures or change test commands to hide them.
- At an unrelated task boundary or when the conversation is getting unwieldy, finish a saveable checkpoint and hand off a concise issue, current base/head/worktree, relevant files, evidence, outstanding checks and next step. Prefer a fresh session with that handoff rather than replaying entire histories. Keep one worker by default; follow the operator's quota, model, and resume instructions and never start extra sessions merely to reset context.
