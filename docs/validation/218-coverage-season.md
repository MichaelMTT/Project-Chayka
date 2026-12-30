# Independent season check of 0.26 board coverage (#218)

Evaluated 49c88620290a1a382ca89af3f1eda3e8fa4cf26e against its archived 0.25.0. No engine, lineup, tactic, or target changes. See the [initial tests](218-board-coverage.md) and [project targets](../SIMULATION_REALISM.md).

## Design and reproduction

Fixed before sampling: generated seasons 4201–4204, supplied seasons 5201–5204. One weekly match day through the end of each regular season. Each game uses the same teams, setup, match seed and native tactics for both versions. Alternate order within each season. As in scripts/seasonlab.mjs, the quick engine advances the common calendar between weekly snapshots. It supplies schedule progression, goalie rotation, fatigue, roster moves and injuries. Only the two live engines supply measured outcomes. This design cannot detect effects that accumulate through a career played entirely on one version.

Run at this commit with Node 24 from the repo root. The supplied directory must contain the standard clubs, players, ratings and coaches CSVs. The script only reads those four named files. Keep the output JSONL local.

```powershell
node scripts/season-pairs-218.mjs "Chayka Assets/data" > season-pairs.jsonl
node scripts/season-pairs-summary-218.mjs season-pairs.jsonl
```

The first run stopped at a duration assertion after 363 pairs. One game logged an extra regulation tick. The resumed run re-created the calendar, retained the 363 completed pairs byte-for-byte by row and resumed at the interrupted fixture. No resampling. Per-60 rates use observed play ticks, ten per second. All denominators exclude stoppages and shootouts. Goals exclude the shootout tiebreaker in the season comparison. The earlier 1,024-pair 6.063-goal result included it. The 54–58 target applies to shots per game, including overtime. A per-60 rate is a diagnostic only.

Pool games for the main tables and PP goals/chances for conversion. Estimate uncertainty from season means or their paired differences, with equal weight for each of eight seasons. Combine the two strata's standard errors in quadrature with weights of one half. Use a conservative approximate 95% t interval with three degrees of freedom. Four seasons per roster source cannot resolve small differences reliably. The supplied seasons share the underlying rosters. No equivalence margin was assumed.

## Decision

Hold promotion as a calibrated release. The sample gives no clear evidence that the coverage fix increased shots or goals. It does show a shared volume problem. All eight 0.26 season means exceeded 58 shots, including both roster sources. Keep the coverage candidate isolated while investigating the shared excess. A rollback to 0.25 alone would leave the problem in place.

The season-weighted difference was −0.244 shots per game (approximate 95% interval −1.161 to +0.673), compared with +0.315 in the fresh-lineup sample. An increase of half a shot is still plausible. The absolute 0.26 interval was 58.89–61.46. The goals difference was under 0.001 (−0.190 to +0.190), with a candidate interval of 6.16–6.71. No additional seeds were selected after seeing the results.

## Season results

All eight calendars reached the playoffs. There were 1,717 usable weekly snapshots out of 1,728. Setup failed before pairing on 11, four generated and seven supplied. Both versions skipped the same fixtures. Backup starts were 31.22% using the season lab's repaired depth chart definition. The 0.25 and 0.26 playing clocks logged two and one extra tenths of regulation respectively across the entire sample. These do not explain the rates. [Machine-readable results and intervals](218-coverage-season.json) list 0.25 first in each pair.

| Source | Pairs | Shots/game 0.25 → 0.26 | Goals/game | Save fraction | PP |
| --- | ---: | ---: | ---: | ---: | ---: |
| Generated | 860 | 60.260 → 60.259 | 6.351 → 6.409 | .8975 → .8968 | 22.40% → 22.14% |
| Supplied | 857 | 60.573 → 60.085 | 6.522 → 6.463 | .8950 → .8952 | 22.23% → 22.33% |
| Pooled | 1,717 | 60.416 → 60.172 | 6.436 → 6.436 | .8963 → .8960 | 22.31% → 22.23% |
| Project bands | | 54–58 | 5.9–6.2 | .897–.903 | 20.5–22.5% |

The two versions scored exactly 11,051 non-shootout goals each. Including the shootout winner gives 6.529 → 6.546. The 10th, 50th and 90th percentiles for goals stayed at 3, 6 and 10. Shots moved from 49, 60 and 72 to 49, 60 and 71. Games with 70 or more shots fell from 258 to 244.

### Exposure, strength and score

- Shots per 60 minutes fell 59.779 → 59.443. Regulation alone generated 59.577 → 59.212 shots per game. Overtime increased from 300 to 326 games and added 0.840 → 0.960 shots per scheduled game. Regulation already exceeds 58.
- Equal penalty strength accounted for 50.623 → 50.302 shots per game. Power-play shots moved 8.607 → 8.636 and short-handed shots 1.187 → 1.235. These classifications use the penalty differential when the shot resolves, with empty nets counted separately as an overlapping condition. Equal penalty strength includes overtime and pulled-goalie situations. PP time rose 8.45 → 8.57 minutes per game. PP goals/chances were 2095/9389 → 2091/9405, implying 77.69% → 77.77% PK.
- Per-team shots per 60 before a goal changed the score were 29.60 → 29.32 tied, 29.86 → 29.66 leading and 30.19 → 30.19 trailing. Tied time rose 31.82% → 33.48%. These are descriptive game states, not randomized tactical interventions.
- Attempts rose 122.34 → 122.66 while expected goals moved 6.468 → 6.490. Expected goals per attempt were .05287 → .05291 including blocked attempts in the denominator. On shots reaching goalies the mean was .06973 → .06963. Slot shots (attack x 66–88 ft, absolute y below 14 ft) were 21.08 → 21.04. High-danger share of shots faced (xG at least .12) moved 12.94% → 13.04%.
- Goalies faced 30.11 → 29.99 shots per team game. Team games where one goalie faced at least 35 fell 25.45% → 23.97%. Empty-net goals were 326 → 339. The save rate remains marginally below the target on both versions. Measure release frequency per possession before adjusting goalie ability or shot conversion.

### Coverage and next tactical test

Use the same [deep-board criteria](218-board-coverage.md) with each club's own tactics. The rows are repeated decisions, not independent possessions. A free opponent is a non-carrier in the slot with no defender within nine feet. Net coverage is a skater within ten feet of (−83,0). Pressure is a skater within nine feet of the puck.

| Defensive system | Decisions 0.25 → 0.26 | Net covered | Free slot opponent | Pressure |
| --- | ---: | ---: | ---: | ---: |
| Collapse | 76,179 → 76,666 | 78.97% → 79.70% | 14.43% → 14.03% | 55.11% → 55.15% |
| Hybrid | 79,690 → 80,087 | 74.83% → 74.90% | 19.58% → 19.85% | 58.62% → 58.38% |
| Zone | 79,531 → 79,635 | 74.89% → 76.10% | 20.31% → 19.95% | 58.16% → 58.08% |
| Man-to-man | 69,286 → 69,257 | 50.33% → 50.15% | 14.65% → 14.75% | 60.63% → 60.90% |

A separate 12-pair mechanism check used generated league 911, Ashford Comets vs Silver Bay Herons, both Man-to-man, match seeds 91101–91112. Of 2,655 decisions, the candidate repaired 190 nominal net-front and 27 slot omissions. In every affected decision a live man mark replaced the changed target. Steering, frames and events matched in all 12 pairs. At 91101 tick 5160 the away centre's base assignment moved from slot to net front but both paths then followed opponent slot 2.

Next measure how often that override leaves a genuine net-side threat uncovered. Compare marked receivers, uncovered rebounds, cross-slot completions and pressure recoveries per possession against an unchanged Man-to-man control. Low geometric net occupancy alone does not demonstrate a missed mark. Avoid forcing every scheme to collapse. No tactical change was tested in the season sample beyond the existing 0.26 candidate.
