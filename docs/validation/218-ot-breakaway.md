# Three-on-three overtime breakaways (#218)

Base `6e9f025bae31661d131f4fffed9e8a5a2d326bf2`, unreleased 0.33.0. No change to the 0.32.0 archive, recording format, shot probability model, goalie ratings or penalty-release logic.

## Decision

The ordinary shot choice declined a shot. The ensuing pass choice previously compared the projected catch with the carrier's solo chance only at five on five. In three-skater regular-season OT, the same comparison now applies inside the existing finishing window when the carrier advances without pressure, neither goalie is pulled and all other skaters are behind now and on a 0.4-second projection. The carrier takes the existing shot path only if the projected outlet is over four feet back and has lower estimated scoring value. A close, slower drive can qualify. The five-on-five speed requirement is unchanged.

Use `node --test tests/js/overtimeBreakaway.test.cjs`. Estimates below come from goalChance at the decision, before shot type, shooter and keeper adjustments. They are model comparisons, not observed NHL conversion rates. Attacking x increases toward the goal at 89 feet.

| Seed and tick | Prior decision | Carrier vs projected catch | New outcome |
|---|---|---|---|
| 91312, 1936 | p880 at x 72.7 passed to p876, projected x 52.6 | 12.1% vs 5.4% | Missed wide |
| 91311, 521 | p703 passed to p705 | 16.0% vs 4.5% | Saved |
| 91602, 42943, full game | p703 passed to p709 | 15.0% vs 3.6% | Missed wide |

In 91312, the goal was 18.5 feet away at 28.5 degrees. The closest defender along the attack axis was 16.3 feet behind. Pressured passes in 91301 and 91304, the wider 91309 play, and controlled closing pursuit and arriving support remained passes.

In MatchController Instant, 91602 finished 5-4 in a shootout on both versions. SHA-256 of JSON [events, frames, states] filtered to t < 4294.3 matched before and after (`86daf4e69826dc7bb29623e2a7e8ef7e7ddd9c49539d2ba3cc295594f1d1a581`). The test verifies the archive, seeks to either side of the shot, and compares the new report and release frames on reopen.

## Paired samples

Use replayLineup with completeUnits for both teams. For forced starts, set period to 3 then call openPeriod. Run each game to the end. Count decisions in the finishing window above and backward passes whose actual pass target is over six feet behind. Compare hashes of the events, ordered random draws and final state for each seed. The generated sample instead uses defaultConfig seed 100 and setupFor on schedule indices 0 through 23 in order, overriding only the match seed.

| Seeds | Setup | Clear decisions | Backward passes | Shots on goal, both clubs | OT winners before shootout | Changed games |
|---|---|---:|---:|---:|---:|---:|
| 91301-91316 | Forced OT, discovery | 3 to 3 | 2 to 0 | 85 to 83 | 9 to 8 | 2 |
| 91401-91464 | Forced OT, independent | 8 to 8 | 6 to 0 | 305 to 308 | 33 to 33 | 6 |
| 91501-91524 | Generated, complete | 0 to 0 | 0 to 0 | 1430 to 1430 | 3 to 3 | 0 |
| 91601-91648 | Fixed lineup, complete | 2 to 2 | 1 to 0 | 2718 to 2719 | 1 to 1 | 1 |

The changed independent OT seeds were 91412, 91446, 91460, 91462, 91463 and 91464. Subsequent play can diverge. The wider solo filter in the [penalty review](218-penalty-release.md) still saw 27 backward passes across 64 decisions after the change in the independent starts. That filter includes pressure, wider angles and regroups. Open entry decisions in that sample had zero dumps and zero backward feeds before and after.

## Scoring limits

The 72 full games had 493 goals including shootout decisions both times and 98 power-play goals on 354 then 353 opportunities. The generated sample averaged 6.00 goals and 59.58 shots. The fixed lineup averaged 7.27 goals and 56.65 shots after the change. These are distinct small samples. One extra shot across 72 games cannot account for the earlier shortened career's 7.29 goals and 65.03 shots per regular game. Roster mix, backup workload and the share of attempts from the slot are hypotheses to separate in a matched full-season comparison. No scoring calibration was attempted.
