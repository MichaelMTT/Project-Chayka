---
name: chayka-match-viewer
description: Use when working on the 2D match screen: rink drawing, playback, cameras, coaching controls or replays.
---

# Match viewer

- `src/renderer/sim/match/controller.mts` keeps the engine a little ahead of the viewer. `playback.mts` picks what to show. `drawRink.ts` and `Rink.tsx` draw. `Coach.tsx` sends commands. `MatchCentre.tsx` is the page.
- Improve it, do not rebuild it.
- The viewer never decides an outcome. It draws frames and sends commands through the engine's `send`. Watched and simulated games must give the same digest.
- Positions are feet from centre ice, ten frames a second. Interpolate for drawing only.
- Tests: `tests/js/playback.test.cjs`, `tests/js/standalone.test.cjs`, `tests/js/replay.test.cjs`. Then watch part of a game in the browser at 1x and at the fastest speed.
