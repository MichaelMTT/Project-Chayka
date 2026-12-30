# Solo rushes in Blue Line Live 0.19.0 — #218

Based on #219 at 7a624e9. The candidate freezes 0.18.0 because it already has recordings. No change to #219, 0.17.0, saved games or the replay contract. If integrated, #199 should pick the next available version after 0.19.0.

## Decision

In live.mts, choose still checks the clock, plays, fumbles and look first. In pass, receiver openness and lane clearance each add up to 0.85 and 1.15 at even strength. A 12-foot retreat only costs 0.024 from forward progress in the attacking zone. A selected pass needed 0.45 minus half of pressure. Seed 7002, Carry in, P2 16:07.4, p701 at attack x 70.36 had a 6.16-foot lead. The projected catch at x 58.89, y 10.57 earned 1.92 with 8.61 feet of lane clearance. The previous engine sent it. The new decision shoots through the usual shot model.

Only a selected outlet over four feet back with lower projected goal chance can give way to a drive. Both goalies must be in at five a side. The carrier needs 15 ft/s toward the net, 8–35 feet remaining along x, within 12 feet of the middle now and 0.4 s ahead, and no worse than a 45-degree angle. All other skaters must be over five feet behind both now and at that horizon. Finish within 20 feet along x and less than 10 feet off center, otherwise aim for the low slot. These are design thresholds, not hockey rules.

[USA Hockey on shooting and early passes](https://www.usahockey.com/news_article/show/750063), [entry width](https://www.usahockey.com/news_article/show/1225312), [neutral-zone regroup](https://www.usahockey.com/news_article/show/879133) and [NHL breakaway analysis](https://www.nhl.com/news/jakub-dobes-frederik-andersen-goalie-matchup-eastern-conference-final) informed the distinction. A drop to a faster teammate, a lateral option or a regroup under pressure remains available. Existing neutral-zone drop and regroup branches are untouched.

## Checks on Windows Node 24.4.0

- Recreate each of the original 17 backward decisions with the 0.18.0 pass method on a fresh candidate instance until the tick before the decision. Four became immediate shots and six became drives. Seven remained passes, including wide approaches and closing pursuit. The six drives passed again 1.0–1.5 s later at attack x 81.9–91.6. The approach improved, but some carries overshoot the slot. An experimental earlier recheck yielded 6.27 goals/game, above the project's 6.2 target ceiling. Keep finishing timing open. Tests in tests/js/soloRush.test.cjs sample both directions and exceptions.
- Run node scripts/replay-audit-218.mjs. Branches diverge after a changed decision. Across six fresh games the broader proxy counted 7/29 backward versus 17/35 before. Home dumps were 53/246 for Carry in versus 109/228 for Dump and chase. Zero forced carrier losses across 2,921 outgoing slots, zero excess active counts and zero leaver mismatches in this sample. All six matched live and reopened reports, states, events, frames and selected subframes. Two fresh Electron 45.8.2 results reopened through Continue → score → Watch the game → Back in a hidden 1024×768 window with a temporary profile. No visual pacing review. Cross-runtime divergence (#169) remains. The OT and SO fixture inputs produced 0–2 and 2–1 regulation results in Electron versus 3–2 OT and 2–3 SO in Node. Each native archive retained the native result.
- Paired scoring check using generated league 100, schedule indices 0–255, match seed 7001 plus index, default tactics and adaptation, no commands, registry result on both versions. This is a tuning sample, not independent league validation.

| Both teams, 256 games                          |  0.18.0 |  0.19.0 |
| ---------------------------------------------- | ------: | ------: |
| Goals/game                                     |    5.95 |    6.14 |
| Shots/game                                     |   55.73 |   57.07 |
| xG/game                                        |    5.98 |    6.17 |
| Attempts with xG ≥0.14                         |   1,637 |   1,815 |
| Shot or goal descriptions containing breakaway |   1,092 |   1,494 |
| Passes                                         | 284,701 | 284,027 |

The first broad intervention reached 61.9 shots/game over 64 games. The narrower candidate stays inside the project goals and shots bands. Breakaway frequency increased and still needs independent calibration. No league-wide tuning, new motion or bench changes.
