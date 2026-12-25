# Project Chayka

An independent hockey management game. Electron, React and TypeScript, no server.

- Start with `DEVELOPMENT_STATUS.md` and the `chayka-project-orientation` skill. There is a skill for each area in `.claude/skills`.
- The game is `src/renderer/sim` and `src/renderer/engine`. It must never need Python, a network, a save file or another game. The NHL 27 save tools in `python`, `automation`, `vendor` and the rest of `src/renderer` are optional.
- Rules live once, in `src/renderer/sim/franchise`. Pages only show them.
- Everything is deterministic from the seed. No `Math.random` or clock in rules or engines. Released engines are frozen.
- Before a commit: `npm run typecheck`, `npm run test:js`, and `npm run smoke` when pages or storage changed.
- Never commit saves, game files, photos, logos, real rosters, credentials, personal paths or `release/`.
- Do not say something works without running it. Name what was not tested.
- End a session with the `chayka-session-handoff` skill.
