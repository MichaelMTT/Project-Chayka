# Blue Line live engine v1

Use the frontend contract at src/renderer/sim/engine/contract.mts. This supersedes the first API draft. The integration entry is liveEngine from src/renderer/sim/engine/liveEngine.mts. The lower-level quarter-second simulation in src/renderer/engine/live.mts is internal.

## Local integration for Claude

Worktree BlueLine-Engine, local/simulation-engine, based on b6fb788. Frontend worktree and master remain untouched. After combining both branches in the integration worktree, import liveEngine into the frontend registry and initialise active to liveEngine. Keep previewEngine available for old preview replays. Store engine id/version, original MatchSetup and accepted receipts as TimedCommand records in insertion order. Skip rejected commands. Do not silently resimulate historical results using a different version.

    import {liveEngine} from "./liveEngine.mts"
    const game = await liveEngine.open(setup)
    const opening = await game.advance(0)
    const batch = await game.advance(10)
    const receipt = await game.send("home", {type:"tactics", tactics:{forecheck:"2-1-2"}})
    const log = [{at:receipt.at, side:receipt.side, command:receipt.command}]
    while (!(await game.advance(game.time+10)).done) {}
    const report = game.report()
    game.close()
    const replay = await liveEngine.open(setup, log)
    const instant = await liveEngine.result(setup, log)

Time arguments are absolute seconds. The engine rounds up to a quarter-second boundary. Pause by withholding calls. Commands apply at engine time so keep the live buffer short. Track frames at 10 Hz, interpolated from 4 Hz simulation ticks. Coordinates and velocities follow the contract in feet relative to centre ice. Positive x points to the first-period home attack. Shot height is an illustrative arc. Loose-puck motion uses 60 Hz board and drag substeps. Render frame motion directly. Use batches of 5 to 30 simulated seconds for playback to bound memory. A result-only simulation skips tracking. Use a worker for season batches to avoid blocking input.

## Model coverage

- Seeded movement, possession, pressure, pass selection and interceptions, shot distance, contested shots, blocks, saves, rebounds, hits, faceoffs, up to two active minors per team, special teams and fatigue.
- Three regulation periods, regular-season 3-on-3 overtime and shootout, repeated five-on-five playoff overtime. Shootouts use event records at the final clock, without individual tracking. The deciding goal only counts toward the team score.
- Bench commands include lines, matching, skater instructions, goalie selection, empty net and one timeout. Changes to on-ice personnel wait until the puck is no longer in flight. Shifts use direct substitutions. Assistant empty-net decisions are simplified.
- Version 0.2.0 adds forecheck and neutral-zone formations, coverage, offensive spacing, breakout lanes, controlled and dump entries, PP and PK positioning, and shot tendencies. The assistant setting for empty nets also enables a simple third-period coaching plan. Every 30 game seconds it considers the score, shots and time remaining. Manual goalie pulls override automated pulls.
- The stoppage feed includes goalie covers, offside, icing and delayed minor whistles. Offside checks use the skater position and a small tolerance near the blue line. Icing applies to selected long clearances and locks automatic line rotation for five game seconds. Minor penalties are assessed at a whistle after the offending team gains possession. Equal-strength goals can wash out a pending minor. Strength changes account for overlapping minors and regular-season overtime.
- Limitations include simplified substitutions, short stoppages on the game clock, no hybrid icing races, no major penalties or injuries, no full collision solver, and no separate bench intelligence settings in contract v1. Shot outcomes still use a probability model. Keep engine versions pinned because the same seed can produce different timelines across versions. Legacy live v0.1.0 is at 5d3ffae.
