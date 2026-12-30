# Reproducible replay arithmetic in Blue Line Live 0.23.0

Parent bd78a892553c199c8c24c9afeb03cc17cc1a6b67, tree 2c2e318bc4325cbd81dba0e49ab7e22feba81cac. See the [0.21.0 trace](169-windows-021.md) for the identical inputs and the pressure threshold that changed the order of random draws. 0.22.0 is a separate held trial. This branch skips that number and includes none of its changes.

## Scope and numerical checks

The engine uses range reduction and fixed polynomial evaluation for skating phases and puck height. The sine and cosine series run to degrees 17 and 16 after reduction to a quadrant using a split half-pi. Above 524,288 radians a modulo fallback trades precision for bounded arguments. This is game arithmetic, with no accuracy claim for arbitrary huge angles. Net angle uses the smaller coordinate ratio and two half-angle steps before an alternating series. The shot model computes only the bounded logistic it needs. Outside [-6, 1] the original probability limits already apply. Within the interval it evaluates a reduced exponential and squares four times.

The live engine also replaces fractional powers with the three physical-order factors and roll times square root of roll. These are preventive changes. The original trace implicated trigonometry and shot math. No global overrides or persisted numerical tables. No changes to the seed, RNG algorithm, shooting coefficients, pressure threshold, replay verification, contract 2, save schema or viewer.

Run node --test tests/js/stableMath.test.cjs. Over 100,001 samples on Node 24.4.0 the maximum absolute differences from native sine, cosine, net angle in radians and clamped probability were 1.12e-16, 1.12e-16, 8.89e-16 and 7.78e-16 or less, respectively. Additional checks cover signed zeros, coordinate axes, non-finite values and long phases through one million radians. The historical solo-rush comparison runs 0.18.0 to the tick before each choice and transfers its state into a current match. This preserves the old numerical setup while testing the current choice with unchanged assertions.

## Runtime comparison on Windows

Run node tests/electron/runtimeMath.cjs from the project root with Electron installed. The test runs Node 24.4.0, Electron 45.8.2 main and a temporary Vite build of the real franchise app. A test-only export exposes the store's reopen function in that build. It stores the native result and archive in isolated IndexedDB, reloads, selects Continue, checks Instant playback and opens the score, Watch the game, 20:00 and Back. No production UI edits.

All six matched score, finish and SHA-256 of the complete report, ordered events, states and frames across all three contexts. The test serializes frame metadata and the raw Float32 motion bits as unsigned words in blocks of 500, then hashes the ordered block hashes. Quick and watched reports also matched the existing replay digest within each process.

| Input on 0.23.0 | Finish | Frame hash prefix |
| --- | --- | --- |
| Power play | 4-8 REG | 9e70abd379ff5749 |
| Overtime | 1-2 OT | a8839d8f91636ccc |
| Shootout | 3-4 SO | 7a1fd004733f3874 |
| Nine coaching commands | 8-4 REG | 67741d8743d023f9 |
| Playoffs | 4-3 OT | fe1d2329558f5def |
| Original divergent input, seed 2775508960 | 6-3 REG | ac74698fe5887c06 |

The last case uses the old input for a new game. The saved 0.21.0 score remains untouched. Eight 0.21.0 source files matched the parent after normalizing adapter export, import paths and line endings. Existing recordings still face their original runtime limits. No cross-OS, different CPU, packaged installer or full visual pacing test here.

## Simulation checks

Run node scripts/replay-audit-218.mjs. All six JSON archive round trips matched reports, events, frames, states and selected subframes. Across 219,595 running frames and 2,484 measured routine changes there were zero strength errors, carrier losses, early entries, distant exits or pose disagreements. Home dumped on 63/248 Carry in entries versus 141/256 Dump and chase entries. There were still 3,441 running team-frames with over six listed bodies, peak 11, including retiring players. Non-routine departures remain open under #218.

Run node scripts/runtime-math-sample.mjs. League 100, schedule indices 0-511, seed 7001 plus index, default tactics and adaptation. Four warm-up pairs, alternating engine order. Times cover registry result including simulation. Goals include shootout decisions.

| 512 games per version | 0.21.0 | 0.23.0 |
| --- | ---: | ---: |
| Goals per game | 6.178 | 6.281 |
| Shots per game | 58.58 | 58.43 |
| Power play | 612/2774 (22.06%) | 622/2755 (22.58%) |
| Implied penalty kill | 77.94% | 77.42% |
| Mean wall time | 96.96 ms | 97.86 ms |

The candidate exceeds the [project bands](../SIMULATION_REALISM.md) of 5.9-6.2 goals, 54-58 shots and 20.5-22.5% PP. Paired differences in goals (+0.104) and shots (-0.152) are smaller than their estimated standard errors (0.145 and 0.471). Mean time increased 0.90 ms (0.93%, paired standard error 0.59 ms). These are descriptive results from one schedule. Run independent league calibration before promotion. No threshold or scoring changes were made to fit this sample.

Next check parity on additional supported platforms and keep historical replay failures visible. Leave #169 and #218 open.

## Independent check

Reused the same benchmark with league seed 2026 and match seeds 17001 plus index, another 512 pairs. Parent versus candidate yielded 5.879 versus 5.869 goals, 58.47 versus 57.75 shots, 631/2979 (21.18%) versus 613/2886 (21.24%) PP, 78.82% versus 78.76% implied PK and 76.26 versus 78.03 ms per game. The paired standard errors were 0.143 goals, 0.478 shots and 0.266 ms. Across both samples the candidate averaged 6.075 goals, 58.091 shots, 21.89% PP and 78.11% implied PK. Shots remain just above 58. Performance overhead was 0.93% and 2.32% on the two runs.

The uninstrumented npm run build:game output also reopened the OT and SO recordings using a temporary copy of extraTime.cjs targeting 0.23.0 in a hidden window. The first immediate Back focus assertion failed after OT. Repeating with one second before checking the same focus assertion passed both games. No focus changes here. npm run check and all 822 JavaScript tests passed.
