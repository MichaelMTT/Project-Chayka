---
name: chayka-project-orientation
description: Start here for any work on Project Chayka. Explains what the game is, where code lives, which commands to run and which rules never bend.
---

# Project orientation

1. Read `DEVELOPMENT_STATUS.md`, then the part of `docs/ARCHITECTURE.md` you need. Open issues are on GitHub under labels `P0` to `P2`.
2. The game is `src/renderer/sim` and `src/renderer/engine`. `scripts` holds the labs.
3. Pick the skill for the area you change.

## Commands
- `npm run typecheck` (2 s), `npm run test:js` (10 s), `npm run smoke` (15 s, plays the built app).
- `npm run dev` serves `franchise.html` on Vite. `.claude/launch.json` has it as `chayka`.

## Never
- Commit saves, game files, photos, logos, credentials, personal paths or anything in `release/`.
- Make the game depend on Python, a network or another game, or read the saves of one.
- Say something works without having run it. Write what was not tested.
