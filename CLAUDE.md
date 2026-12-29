# Project Chayka

For ongoing development use docs/QUEUE.md and the batch loop in CONTRIBUTING.md. Commit each verified issue locally, then continue within the authorized scope. Push once per related batch.

An independent hockey management game. Electron, React and TypeScript, no server.

- Read `DEVELOPMENT_STATUS.md` once. Use `docs/TEAM_PLAN.md` for priorities and ownership. Read only the assigned criteria and relevant skills in `.claude/skills`.
- The game is `src/renderer/sim` and `src/renderer/engine`. It must never need Python or a network.
- Rules live once, in `src/renderer/sim/franchise`. Pages only show them.
- Everything is deterministic from the seed. No `Math.random` or clock in rules or engines. Released engines are frozen.
- Before committing run `npm run check` (includes typecheck) and `npm run test:js`. Add `npm run smoke` for pages, startup or storage.
- Never commit credentials, personal paths or `release/`.
- Do not say something works without running it. Name what was not tested.
- End a session with the `chayka-session-handoff` skill.
