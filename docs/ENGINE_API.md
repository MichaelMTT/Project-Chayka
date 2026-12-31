# Blue Line Live engine

The contract is `src/renderer/sim/engine/contract.mts`. The engine is `liveEngine` in `src/renderer/sim/engine/liveEngine.mts`, id `blue-line-live`, version 0.35.0, contract 2. It checks its input and runs `LiveMatch` from `src/renderer/engine/live.mts`, which is internal.

## Use

    import { liveEngine } from "./liveEngine.mts"
    const game = await liveEngine.open(setup)
    const batch = await game.advance(10)
    const receipt = await game.send("home", { type: "tactics", tactics: { forecheck: "2-1-2" } })
    const log = [{ at: receipt.at, side: receipt.side, command: receipt.command }]
    while (!(await game.advance(game.time + 10)).done) {}
    const report = game.report()
    const instant = await liveEngine.result(setup, log)

- Times are absolute seconds. `advance(t)` always reaches t or the end of the game. The engine runs ten ticks a second, and each tick is one frame.
- Keep accepted receipts, oldest first. The setup and that list reproduce the game exactly, watched or not. Skip rejected commands.
- A session cannot go back. To change something at an earlier moment, open the setup again with the accepted commands from before it, `advance` to that moment, `send` those from that same moment again in their order, then the new one. The match page does this for every change, because the engine runs ahead of the viewer. Up to that moment the frames and events are the same as before.
- Coordinates are feet from centre ice. The home club attacks positive x in period 1. Positive y is the right-hand side of a club attacking positive x.
- `result` skips frames. It takes about 70 ms alone and about 110 ms when 11 run side by side.

## Contract 2

It only adds optional fields, so contract 1 setups and engines still work. Left out means no effect.

| Field | Neutral | What it does, since 0.3.0 |
| --- | --- | --- |
| `players[].freshness` | 100 | Upper limit on energy for the night. Energy affects speed and every rating |
| `players[].abilities` | none | Distinct abilities for the player’s position, each tier 1 to 3. The tiers stand for 4, 7 or 11 rating points, scaled for each ability and used only in its own situation. Without the field a game plays exactly as before |
| `teams[].staff.coach` | 60 | Reads of the opponent's passes, when to press or pull the goalie |
| `teams[].staff.assistants` | 60 | Passing on the power play and pass reading while short |
| `teams[].staff.goalies` | 60 | Chance of a goal against |
| `teams[].staff.trainer` | 60 | Recovery on the bench during the game |
| `teams[].chemistry` | 50 | Passing choice, accuracy and reception at five on five |
| `teams[].tactics.drawAttack`, `drawNeutral`, `drawOwn` | hold the puck | Since 0.13.0: the set play after a clean faceoff win at five against five, by the winner's zone. A `faceoff` event that starts one carries `play`. Without the fields a game plays exactly as on 0.12.0 |
| `teams[].players[].fragility` | 1 | Since 0.16.0: times the usual risk of an injury, 0 to 5 |
| `teams[].iceTime` | the usual split | Since 0.15.0: shares in percent for four lines, three pairs and the first power-play unit. `src/renderer/engine/minutes.mts` turns them into targets, and the bench steers by the minutes everyone really played |
| `teams[].instructions[].evenStrength`, `powerPlay`, `penaltyKill` | `Team default` | Since 0.15.0: More or Less time for one skater. Without these fields a game plays exactly as on 0.14.0 |
| `teams[].adapts` | off | Since 0.17.0: `true` lets the bench change its own system during the game, from the score, the clock and the pucks it lost in its own zone. It uses only tactics every coach can choose, and each change is a `coaching` event. The game sets it for every club but the user's |
| `rules.injuries` | on | `false` turns injuries off |
| `rules.overtime` | 3 on 3 and a shootout | Regular season only. `skaters` a side in five minutes of overtime, 0 for none, and `shootout`. Without a shootout a tied game ends with `finish` `TIE`. Added to 0.12.0: without the field a game plays exactly as before |

Reports add `suspensions`. Events add `shotType`, `infraction`, `suspension` and the type `coaching`, sent when a change reaches the ice.

## Assigned positions in 0.35.0

A player sheet can carry a training slot and tier, sampled at puck drop. Ten qualifying games remove one third of the penalty and thirty remove two thirds. Forty qualify the alternate through the existing development plan. Older sheets have no partial credit. The assigned even-strength slot changes on deployment. Temporary coverage and faceoff selection do not set a new role. Special teams, reduced units and six-skater deployments use normal ratings.

The tuning assumptions are 1% for switching sides, 2% between centre and wing, and 8% across the defence/forward boundary. Only passing, puck handling and the duties of the assigned slot (shooting for wings, defence for defencemen, defence and draws for centres) are reduced. The editor uses displayed ratings and the match applies the same factors to its usual quality scale before fatigue. Natural and qualified players face no deduction. The role's own attribute weights determine the displayed overall.

## Skating around the goals in 0.34.0

Skaters take a route around the posts when the cage blocks their assigned path. Contact along the frame preserves tangential motion. This changes future play, so 0.33.0 recordings use their original paths. See [the matched replay checks](validation/218-goal-frame.md).

## Bench orders and entries in 0.33.0

- Optional `lines.threeOnThree`, `fourOnFour`, `powerPlayFour` and `penaltyKillThree` each contain two rows. Slot order is defined in `contract.mts`. Without a short unit the coach fills the strength from the existing sheet. Five-on-five position fit now uses the better of primary and optional alternate.
- Engines listing `next-unit` in `info.models` accept `{ type: "next-unit", request: { unit: "forwards", index: 1 } }` to queue line 2. One request per bench waits for the next legal change at its strength. A newer order replaces it, and `request: null` cancels it. Skaters who have already changed stay on the ice until their next change. Only a coaching event with `deployed` confirms the full unit has entered. An order can expire without deploying when the game ends.
- A carrier with speed through an open lane can carry instead of passing behind the rush. A closing opponent or offside risk keeps a regroup available. Tired trios facing pressure past centre are more likely to dump for a change. These are simulation choices, not measured NHL frequencies. See `tests/js/nextChange.test.cjs` for the seeded comparison and archive check.

## Ratings

Since 0.5.0 the engine reads ratings through `curve.mts` once, when a player joins the game. All its rules compare the quality behind a rating. An engine before 0.5.0 expects the older, narrower ratings.

## What it models

- Movement, checking, passes, interceptions, loose pucks, board play, entries, forechecks and coverage for every tactic in the contract.
- Where a club wants its skaters is in `shape.mts`. What a system gives and costs beside that is in `systems.mts`: every entry has a price. A skater out of position at even strength loses 2 to 8% of their ratings.
- One event for each shot attempt, with outcome, shot type and one expected goals value. A goal is a `goal` event and not also a `shot`.
- Hits only for body contact, one for each collision. Takeaways and giveaways only when a player takes or gives away a controlled puck.
- Up to two assists for the last two teammates who touched the puck in the same possession. If the other club has it for less than a second, the possession goes on.
- Expected goals are for an average shooter against an average goalie, since 0.6.0. Before, both ratings were in the number, so a good goalie seemed to face easy shots.
- `lines.extra`, since 0.7.0: the six skaters who play while the goalie is pulled. They come on at the next whistle or change, and go off when they are tired. Left out, the bench adds one skater to whoever is out.
- `drawn` in a player's statistics, since 0.6.0: penalty minutes that cost the other club a skater. Left out while it is zero.
- Named infractions from the play they happen in. Minors, double minors, majors, coincidental minors, delayed calls, five on three, and suspensions for the worst majors.
- Injuries from hits, blocked shots and, rarely, saves. The player leaves the game and the lines adjust.
- Three-on-three overtime and a tracked shootout in the regular season, or the overtime of `rules.overtime`. Full five-on-five overtime in the playoffs.

## Limits

- Shots are decided by a probability model fed by the tracked situation, not by puck physics at the net.
- No video review, penalty shots or hybrid icing races. A fight is a pair of majors, without its own animation.
- The values behind tactics, staff and chemistry are design choices, balanced so that no option is a free win. They are not fitted to real clubs.
- The strength of abilities is a design choice too. A whole team holding one at the top tier gained 0 to 0.7 goals a game in 220 games each (margin about 0.27), so one player moves a game only slightly. What the abilities of NHL 27 do inside its own engine is not known.
- Changing how the engine plays needs a new version. First copy the released one into `sim/engine/frozen` and add it to `known` in `registry.mts`, or older recordings cannot be watched. `scripts/engine-fixtures.mjs` records reference games, and `tests/js/recordings.test.cjs` replays them.

## Active players in a frame

Since 0.25.0, the first `activeCount` IDs in `onIce` are the active participants across both teams, including goalies in play. Everyone after that index is departing. Each ID retains four motion values in the original order. The count is optional in contract 2. For older recordings the shared decoder still uses team order, goalie position in the list and the six-player limit. That fallback is ambiguous on short-handed goalie pulls. See [the paired replay check](validation/218-goalie-membership.md).

## Versions

[0.29.0](validation/218-pass-receiver.md) follows 0.25.0. Separate unintegrated candidates reserve 0.26 through 0.28. On completed passes, `other` and the event text identify the skater who caught the puck. Failed passes retain the intended target.

0.22.0 is reserved for a separate, unintegrated stoppage trial. 0.23.0 follows 0.21.0 on main and changes the arithmetic used for simulation. The 0.23.0 archive includes stableMath.mts. [0.24.0](validation/218-rush-window.md) changes solo approaches. See [runtime validation](validation/169-stable-math.md).

| Version | Where | Contract |
| --- | --- | --- |
| 0.33.0 | `sim/engine/frozen/live-0.33.0` | 2 |
| 0.35.0 | `sim/engine/liveEngine.mts` | 2 |
| 0.34.0 | `sim/engine/frozen/live-0.34.0` | 2 |
| 0.31.0 and 0.32.0 | `sim/engine/frozen/live-<version>` | 2 |
| 0.29.0 | `sim/engine/frozen/live-0.29.0/index.mts` | 2 |
| 0.25.0 | `sim/engine/frozen/live-0.25.0/index.mts` | 2 |
| 0.24.0 | `sim/engine/frozen/live-0.24.0` | 2 |
| 0.23.0 | `sim/engine/frozen/live-0.23.0` | 2 |
| 0.7.0 to 0.21.0 | `sim/engine/frozen/live-<version>` | 2 |
| 0.6.0 | `sim/engine/frozen/live-0.6.0` | 2 |
| 0.5.0 | `sim/engine/frozen/live-0.5.0` | 2 |
| 0.4.0 | `sim/engine/frozen/live-0.4.0` | 2 |
| 0.3.0 | `sim/engine/frozen/live-0.3.0` | 2 |
| 0.2.0 | `sim/engine/frozen/live-0.2.0` | 1 |
| Preview 1 | `sim/engine/preview.mts` | 1 |

A recording names its engine and version, and carries a digest of the whole game. It opens only if playing it again gives the same digest. Recordings from before digests are compared by score.
