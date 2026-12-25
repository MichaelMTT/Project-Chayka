# Frontend requirements

## Rules the interface keeps

1. The engine decides everything that happens in a game. The interface never adjusts a result, a rating or a statistic.
2. A value the engine does not send shows as a dash or a short message, never as an estimate.
3. Coaching goes through `MatchSession.send`. The panel shows the engine's receipt: when it applies, whether it is modelled, or why it was rejected.
4. Only `engine/registry.mts` chooses an engine. `registerEngine` sets the one new games use, `engineFor` finds the one a recorded game used, and the workers run whichever was asked for. An engine with `preview: true` puts a visible label in the header.
5. A stored replay is shown only if the same engine id and version give the same score.
6. Nothing later than the viewed moment appears in any panel.

## What the interface needs from an engine

- Contract version 1 in `src/renderer/sim/engine/contract.mts`.
- The same setup and command log must give the same game, tracked or not.
- Frames at 10 Hz or more, with velocities in feet per second. The interface draws between them.
- `result` without tracking in about 50 ms. A season is 1,312 games, run on up to six workers.
- No DOM, storage or network use, so it can run in a worker and in Node.

`tests/js/frontendEngine.test.cjs` checks these rules. A new engine should pass it before it is registered.

## Franchise rules owned here

Cap, contracts, trades, waivers, development, scouting, draft order, playoffs and awards are in `sim/franchise`. Trade values, asking prices, growth and scouting ranges are design choices and are not fitted to real league data.

## Design

- The 2.0.0 style sheets load first and in the same order. `sim.css` holds layout only.
- Desktop windows from 1024x700. Type grows by 25% from 2240x1200.
- Tabs move with the arrow keys. Settings lists the match keys.
