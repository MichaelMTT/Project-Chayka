# Live penalty releases and replay checks (#218)

Base `4e202bda08a721ef6895b98962fcacd19d1365d1`, unreleased Blue Line Live 0.33.0. All inputs were generated or came from the existing synthetic replay fixtures. No installed careers were opened.

## Manpower regression

Run `node --test tests/js/penaltyRelease.test.cjs tests/js/specialChange.test.cjs tests/js/v100MatchDecisions.test.cjs tests/js/nextChange.test.cjs`.

The new test's seed 7002 cases put a tenth of a second on the first assessment. Before the fix, both three- and four-skater overtime went from 3v4 to 4v4 when the second half of a double minor began. In both formats, a waiting third penalty also permitted a fourth skater in a 3v5. With a simultaneous expiry and continuation the wrong skater joined in regulation and two joined in OT. Seven of nine controlled cases failed on the base. All nine passed after checking the change in the number of short-handed slots and skipping continuing assessments. An actual OT release still adds the returning skater until the whistle.

## Generated career

Use the advance loop from `scripts/careerlab.mjs` with the registry engine, one career, seed 281, eight clubs, four playoff clubs, 14 games and two seasons. Observe reports before the lab discards events. Separate the affiliate and junior cup by the `a-` and `cup-` match ID prefixes. Goals use final scores including shootout decisions. Shots use both final team totals. Ranges are the 10th and 90th percentiles at rounded indices on the sorted values.

| Top league | Games | Goals/game (range) | Shots/game (range) | PP goals/opportunities |
|---|---:|---:|---:|---:|
| 2026 regular | 56 | 7.55 (4-12) | 64.75 (55-76) | 87/348 |
| 2026 playoffs | 19 | 7.05 (4-9) | 63.84 (54-73) | 37/136 |
| 2027 regular | 56 | 7.02 (4-11) | 65.30 (53-78) | 63/325 |
| 2027 playoffs | 20 | 6.50 (5-9) | 64.55 (54-78) | 30/136 |

Across all competitions both runs gave 309 games, 2,054 goals, 16,855 shots, 421/1,853 on power plays, 11,208,525 live ticks and 129,148 routine exchanges. The SHA-256 of JSON rows [season, playoff flag as 0/1, combined goals, combined shots] in invocation order grouped by season then flag matched on both runs (`f7f1a39f19880f5e0bfedcd578c388dcd3cbee9be70984f19e31c3fe131f4489`). The first run pooled competitions. Only the second recorded separate league totals. No routine exchange exceeded five feet or changed the carrier. No active skater was still boxed. These checks cannot catch a wrong authorized count by themselves. The controlled cases above exercise that distinction.

Top-league regular scoring and shot means exceed the [project bands](../SIMULATION_REALISM.md). Eight teams and shortened seasons limit transfer to a full league.

## Penalties and tactical decisions

Use the [seven selected minor categories](199-close-game.md) and exclude simultaneous opposing assessments. Regular regulation had 558 selected calls over 112 games (4.98/60). The 39 playoff games had 239 over 2,377.7 minutes (6.03/60). In the last ten regulation minutes tied or within one goal, regular season had 42 over 433.8 minutes and playoffs had 8 over 179.6 (5.81 and 2.67/60). Playoff overtime had 8 in only 37.7 minutes. The small OT denominator and different teams limit comparisons. On replayLineup seeds 91301-91312 with completeUnits, changing only the playoff flag produced the same 71 regulation assessments by player, period, clock, infraction and minutes. No whistle rate changes.

Run `node scripts/replay-audit-218.mjs`. Six games reopened through MatchController with matching reports, events, states, frames and sampled subframes. In 218,843 running frames with 2,465 routine exchanges there were zero strength, carrier or departing-player classification errors. Home dump entries were 46/244 under Carry in and 108/252 under Dump and chase. The broad solo-drive filter still found 13 backward feeds among 55 decisions.

For a separate check, use replayLineup seeds 91301-91316 with completeUnits on both teams. Set period to 3 and call openPeriod to start OT. Of 241 3v3 decisions with attacking x in (1,25], 87 met openEntry. None of those 87 dumped or passed back more than six feet. Deeper in the zone, the replay audit's solo filter applied to OT instead of 5v5 found 9 backward passes in 20 decisions. At seed 91312 tick 1936, p880 passed from attacking x 72.7 to p876 at projected x 51.4 with the nearest defender 16.3 feet behind in x. The existing solo-drive comparison is limited to 5v5. Assess shot quality and closing speed on independent OT cases before changing shot choice. This remains open.
