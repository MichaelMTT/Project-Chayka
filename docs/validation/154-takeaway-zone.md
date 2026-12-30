# Takeaway location and breakout decisions (#154, #218)

0.28.0 starts from main 72c650754b926c386d13f912507b07f3d5ab6d11. The nine archived 0.25.0 sources match that revision after import relocation, the adapter export rename and newline normalization. Contract 2 and historical recordings are unchanged. Separate 0.26 and 0.27 trials are excluded.

## Mechanism and replay

The passer can still be deep in their zone when a pass is intercepted in neutral ice. Count a defensive-zone loss only if the puck at the takeaway is strictly inside the losing team's blue line (signed x below -25 feet). This is the same coordinate the event records. The three-loss threshold, period reset, opposing forecheck test and user tactics remain unchanged.

Run `node scripts/takeaway-zone-218.mjs` with Node 24. League seed 911, schedule entries 0–11, seeds 91101–91112, both benches adaptive with 2-1-2 and Stretch pass. Reconstruct each side's losses from event positions for each period, then compare every adaptive read with the expected response.

| Measure | 0.25 | 0.28 |
| --- | ---: | ---: |
| Misclassified takeaways / total | 12 / 318 | 0 / 311 |
| False Reverse reads / all reads | 39 / 4522 | 0 / 4508 |
| Missed reads | 0 | 0 |
| False switches to Reverse | 3 | 0 |
| Valid switches to Reverse | 7 | 7 |
| Goals / shots across 12 games | 83 / 763 | 86 / 765 |

The 39 reads were repeated decisions in three away-team games (19, 7 and 13 in seeds 91101, 91102 and 91110). In 91101 the second-period losses were at signed x of -86.49, -6.82 and -36.02 feet. At tick 14525 the passer was at -42.63. Events matched through tick 23099. At 23100 Silver Bay kept Stretch pass instead of switching to Reverse. By 23262 p322 was at x 16.51 instead of 10.71. The final home-away score went from 2–3 to 1–5 and shots from 59 to 58. Changed tactics affect actual movement and later play. A different final score does not establish a better result.

Run `node --test tests/js/takeawayZone.test.cjs` for the original seed, mirrored directions, blue-line boundary, genuine pressure, a changed opposing forecheck and user versus adaptive control. Run `node tests/electron/runtimeMath.cjs` for Node, Electron main and bundled renderer parity and native replay reopening. All seven cases matched and reopened, including the 91101 digest prefix `bac975177fdc0412`.

## Independent calibration check

Used the interleaved design of `scripts/runtime-math-sample.mjs` with versions 0.25.0 and 0.28.0, 256 pairs from generated league 100, schedule indices 0–255, game seeds 7001–7256 and normal team tactics. Goals exclude the shootout tiebreak. Both totals include overtime and are per game. Approximate paired 95% intervals use mean difference plus or minus 1.96 standard errors.

| Metric | 0.25 | 0.28 | Change (95% interval) | Target |
| --- | ---: | ---: | --- | --- |
| Goals | 6.348 | 6.301 | -0.047 (-0.150 to +0.056) | 5.9–6.2 |
| Shots | 58.547 | 58.629 | +0.082 (-0.140 to +0.304) | 54–58 |
| Power play | 320/1441 (22.21%) | 319/1443 (22.11%) | -0.10 percentage points | 20.5–22.5% |
| Penalty kill | 77.79% | 77.89% | +0.10 percentage points | |

Both versions exceed the absolute goals and shots ranges. Neither paired interval excludes zero or establishes equivalence. This sample uses opening rosters and does not test progressed seasons. Hold for calibration review. No shooting or goaltending parameters were adjusted.
