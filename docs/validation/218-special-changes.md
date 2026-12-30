# Live unit changes in 0.21.0 (#218)

Parent 637c9623425438ba1984df37a88b76c3fc61469e (#223). The eight frozen 0.20.0 sources match that commit after normalizing import paths, adapter export name and line endings. No prior fixtures changed. Contract 2 and the viewer are unchanged.

## Decision and coverage

Continue the [bench approach](218-bench.md) for healthy, stable units with both goalies in. Whether a coach calls a full special unit or a group, only one skater per club approaches the bench at a time. Active ice time and fatigue continue through the route. Special teams and three-aside OT keep their positional fit rules. At reduced strength, recheck clearance before a request and during the route. The puck must be beyond attack x = -10 with possession or beyond 45 otherwise, even for overdue shifts. An interrupted approach can leave a mixed unit.

A live penalty return adds an authorized skater at the penalty box and invalidates both units' routes. It does not need a bench departure. Count follows current live strength until the whistle, including temporary OT 4v4. Keep only slots still in the new plan when rotating a group after a return. At 5v3 in three-aside OT, preserve all five distinct slots. Previously the fourth slot could duplicate the fifth.

tests/js/specialChange.test.cjs covers PP, four- and three-man kills, matching minors, three- and four-aside OT, OT 5v3, a live box return and whistle, a dangerous reversal, possession and a goalie pull. The original 7001 bench test uses the frozen eligibility rule through tick 2159 to reproduce its original pre-change state, then executes current code with the same assertions.

## Windows Node 24.4.0

Run node scripts/replay-audit-218.mjs --bench and again without the flag. The --prior flag selects the original 0.19.0 comparison. League 100, seeds 7001-7003, Carry in and Dump and chase. Each version matched all six watched and JSON-reopened reports, events, states, frames and sampled subframes.

| Six games | 0.20.0 | 0.21.0 |
| --- | ---: | ---: |
| Routine live handoffs | 2,708 | 2,520 |
| PP beyond five feet / total | 164 / 164 | 0 / 67 |
| PK beyond five feet / total | 102 / 102 | 0 / 75 |
| 4v4 beyond five feet / total | 28 / 28 | 0 / 1 |
| 3v3 beyond five feet / total | 107 / 107 | no handoffs |
| 5v5 beyond five feet / total | 0 / 2,307 | 0 / 2,377 |
| Entrants outside gate / inactive holders / active leavers | 0 / 0 / 0 | 0 / 0 / 0 |
| Departing player-frames / maximum overlap | 15,435 / 6 s | 2,520 / 0.1 s |
| Running team-frames with over six bodies / total | 5,895 / 448,860 | 2,815 / 433,570 |
| Incorrect active count / pose discrepancies | 0 / 0 | 0 / 0 |
| Penalty returns / OT running frames | 20 / 8,430 | 28 / 785 |

Games diverge, so opportunity counts differ. The new approach averaged 3.43 s, maximum 7.7 s. The peak remained 11 listed bodies on one side across all situations. Additional full runs with 0.21.0 overtime and shootout fixture setups, each with three- and four-aside OT, yielded 6, 15, 20 and 7 OT handoffs across 8,248 running OT frames. All had legal counts and the maximum gate distance was 4.942 feet or less.

League 100, schedule indices 0-255, seeds 7001 plus index, default tactics and adaptation, registry result without commands. Goals including shootout decisions went from 1,528 to 1,558 (5.97 to 6.09 per game), shots 14,940 to 14,987 (58.36 to 58.54), PP 278/1,373 to 294/1,410 (20.25% to 20.85%), implied PK 79.75% to 79.15%. Both samples exceed the [58-shot ceiling](../SIMULATION_REALISM.md). The new goals and PP means are within the project bands. A trial without clearance checks reached 6.68 goals and 25.57% PP. No shot or goal tuning.

## Native limits and next step

Electron 45.8.2, hidden 1024x768 test based on tests/electron/extraTime.cjs with isolated IndexedDB. Compared full fresh watched and quick reports excluding pass events omitted by quick play and their event numbering. The watched archives reopened through Continue, score, Watch the game, 20:00 and Back with the same summary and no renderer errors. Regulation 3-6 (seed 3111850131), OT 4-5 (7001) and SO 5-4 (7004). Focus restored on the latter two only. The original Node fixture inputs produced 1-5 REG, 3-2 OT, 3-4 SO versus 3-6 REG, 2-1 REG, 3-6 REG in Electron. Native overtime and shootout used alternate seeds. Keep #169 open.

No full visual pacing review. Stoppage motion, injury replacements, goalie substitutions and short-handed empty-net pose inference remain separate. Unit time still follows selection while skater time follows actual membership. Next coordinate explicit active membership with the viewer owner and isolate non-routine departure tails. Keep #218 open.
