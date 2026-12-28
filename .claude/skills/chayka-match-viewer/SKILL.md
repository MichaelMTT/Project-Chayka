---
name: chayka-match-viewer
description: Use when working on the 2D match screen: rink drawing, playback, cameras, coaching controls or replays.
---

# Match viewer

- `src/renderer/sim/match/controller.mts` keeps the engine a little ahead of the viewer. `playback.mts` picks what to show. `drawRink.ts` and `Rink.tsx` draw. `pose.mts` says which way a body faces, who is leaving and what gets a word on the ice. `Coach.tsx` sends commands. A command takes effect at the furthest moment seen: the controller throws away what was simulated past it and plays the same game up to there again. `MatchCentre.tsx` is the page: the rink, the timeline, the controls and who is on the ice on the left, the panels on the right. `Bench.tsx` is the first panel. `orders.mts` has its rules without React: the quick changes, what the assistant points out, and the numbers before and since a change.
- Improve it, do not rebuild it. Nothing stands on the page twice, and only the panels scroll.
- A quick change names the real settings it sends and goes back to the club's sheet from before the game. The club's sheet as it is now comes from the receipts (`sheetNow`), so every panel shows the same one.
- A sentence of the assistant counts what has happened up to the moment on screen. It never says what a change did or will do.
- The viewer never decides an outcome. It draws frames and sends commands through the engine's `send`. Watched and simulated games must give the same digest.
- Positions are feet from centre ice, ten frames a second. Interpolate for drawing only.
- The drawing never moves a skater. A carried puck is drawn on the blade, up to four feet from where the engine keeps it.
- `node scripts/motionlab.mjs` prints how skaters move and overlap in about five seconds. Run it before and after a change to the engine or the drawing. `node scripts/shapelab.mjs` prints where skaters stand in each phase, also for one system: `--set=forecheck:2-1-2`.
- Tests: `tests/js/gameScreen.test.cjs`, `tests/js/playback.test.cjs`, `tests/js/standalone.test.cjs`, `tests/js/replay.test.cjs`. Then watch part of a game in the browser at 1x and at the fastest speed.
