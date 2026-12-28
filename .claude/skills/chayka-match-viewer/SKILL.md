---
name: chayka-match-viewer
description: Use when working on the 2D match screen: rink drawing, playback, cameras, coaching controls or replays.
---

# Match viewer

- `src/renderer/sim/match/controller.mts` keeps the engine a little ahead of the viewer. `playback.mts` picks what to show. `drawRink.ts` and `Rink.tsx` draw. `pose.mts` says which way a body faces, who is leaving and what gets a word on the ice. `Coach.tsx` sends commands. A command takes effect at the furthest moment seen: the controller throws away what was simulated past it and plays the same game up to there again. `MatchCentre.tsx` is the page.
- Improve it, do not rebuild it.
- The viewer never decides an outcome. It draws frames and sends commands through the engine's `send`. Watched and simulated games must give the same digest.
- Positions are feet from centre ice, ten frames a second. Interpolate for drawing only.
- The drawing never moves a skater. A carried puck is drawn on the blade, up to four feet from where the engine keeps it.
- `node scripts/motionlab.mjs` prints how skaters move and overlap in about five seconds. Run it before and after a change to the engine or the drawing. `node scripts/shapelab.mjs` prints where skaters stand in each phase, also for one system: `--set=forecheck:2-1-2`.
- Tests: `tests/js/playback.test.cjs`, `tests/js/standalone.test.cjs`, `tests/js/replay.test.cjs`. Then watch part of a game in the browser at 1x and at the fastest speed.
