# Skill vector v2 · prospective lab only

Base f5b357ff. The initial five channels used 0.36.0-lab.skills.1. The expanded lab uses 0.36.0-lab.skills.2. Reproduce with Node 24 using
`node --test tests/js/vectorLab238.test.cjs` and `node scripts/vectorPanel238.mjs`.
Only the private module URL receives the site substitutions. Check the LF-normalized
0.35 source and dependency hashes before loading. No runtime registration, production
data, save migration, gameplay UI or scouting export. Keep the prior shift checkpoint 5b47251.

The typed vector is a sparse per-skater map. Missing and unknown values use stock behavior.
Reject unsupported keys, cross-position inputs, ambiguous IDs, nonfinite values, unsupported versions,
claimed direct measurements and exact grades without uncertainty. A fictional prior uses
a central scenario value with explicit low and high sensitivity bounds. These are deliberate
fictional inputs in post-curve quality units, not measured ratings or confidence intervals.
The harness trusts its synthetic fixture producer. A production importer would need proven
provenance and viewer-specific access control. No role fit, overall or category bonus.
The private recording includes the pinned engine, setup, command tape and vector.
A regular tape alone cannot reconstruct an intervention.

| Channel        | Single replacement                                                      | Still controlled separately                                    |
| -------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| Wrist accuracy | Shooting term in conditional miss probability                           | Goal odds, shot choice, blocks, other shot types               |
| Wrist power    | Nominal wrist flight speed of 98 ft/s plus 0.6 per point relative to 75 | Existing Power ability, shot choice, conversion                |
| Passing        | Passing term in lateral target error                                    | Existing Tape ability once, pass selection, receiver and speed |
| Shot volume    | Willingness term in look                                                | Placement and scoring                                          |
| Blocking       | In-lane block probability                                               | Stick checking, penalties                                      |

Use the actual assigned slot for duty adjustments, including -1 on temporary assignments.
Apply fatigue once to rating substitutions. Flight speed replaces a constant. On this
engine, outcome precedes trajectory and a faster release can beat the buzzer. Neither
flight speed nor the conditional miss test directly establishes improved scoring.
Wrist reads include opportunities that later fail other conditions.

## Controlled checks and withheld trajectories

At quality 60 and 90, 94 and 76 of 200 matched non-goal wrist draws missed. One fixed
saved trajectory took 6 and 5 ticks. With the same receiver, energy, pressure, Tape and
uniforms the lateral errors were 1.226 and 0.929 feet. The speed coefficient and prior
bounds are experimental. No real player technique is estimated.

Twelve seeds 23880–23891, three opponent depth profiles, one original synthetic lineup
pair. Use the home first forward line and 65 [53,77] in each active channel. This is a
downward stress test from a strong line. No tuning from the outcomes.

| Arm            | Both clubs' attempts | Goals from shots | Penalty events | Target line guarded unblocked wrist misses | Target line completed passes |
| -------------- | -------------------: | ---------------: | -------------: | -----------------------------------------: | ---------------------------: |
| Stock fallback |                 1313 |               91 |             64 |                                      12/37 |                    1121/1473 |
| Accuracy       |                 1302 |               89 |             63 |                                      13/35 |                    1116/1468 |
| Power          |                 1292 |               93 |             65 |                                       9/38 |                    1107/1440 |
| Passing        |                 1326 |               64 |             69 |                                      17/49 |                    1026/1371 |
| Combined       |                 1305 |               66 |             61 |                                      21/45 |                    1041/1374 |

Paired mean goal differences per game and approximate 95% t half-widths in arm order
are -0.17 ± 0.37, +0.17 ± 0.76, -2.25 ± 2.53 and -2.08 ± 2.74. All include zero.
The large passing swing is a balance warning. Total flight time depends on which shots
occurred, distance and outcomes. Same seeds do not keep random decisions aligned once
branches diverge. This panel cannot validate accuracy, conversion, safety or calibration.

Seed 23883 in the passing and combined arms exposed a second-period restart at clock
zero, followed by one extra credited tenth in the inherited loop. The observer flags and
excludes this from legal exposure while reconciling the sheet. Other gaps and post-horn
shots fail closed. No clock behavior was fixed.

## Remaining gates

An authorized shift and event feed is still absent. Sportradar documents
[shift times](https://developer.sportradar.com/ice-hockey/reference/nhl-game-time-on-ice)
and [events](https://developer.sportradar.com/ice-hockey/reference/nhl-game-play-by-play).
[Trial terms](https://developer.sportradar.com/sportradar-updates/page/terms-and-conditions)
do not establish permission for game distribution. A wrapper license cannot grant rights
to upstream data. No raw provider files were accessed.

Keep offline pending clock review, narrower position-sensitive prior validation,
independent lineup and workload coverage, sustained balance and realistic scoring tests,
a frozen production dependency graph, save migration and native privacy/replay checks.

## Release families and rebound control

Use `node scripts/releasePanel238.mjs` to reproduce the extension. The vector now accepts
ten named inputs. Passing remains parked. Snap and slap accuracy use the wrist conditional
miss mechanism on their own release family only. Nominal speed at 75 is 98 ft/s for snaps
and 128 for slaps with the same experimental slope. No effect on tips, one-timers, backhands,
selection or goal odds. No new measurement claim. Smother still contributes once to the
existing deflection calculation. Only after a guarded save survives the cover decision does
the goalie rebound input replace the general goaltending term in the direction check.
A central return is the engine's dangerous rebound branch, not a guaranteed scoring chance.

- At inputs 60 and 90, both shot families recorded 94 and 76 misses per 200 matched
  non-goal draws. With ten release locations per family, higher speed reduced flight ticks
  for seven snaps and four slaps. Other flights tied at 0.1-second resolution.
- At the same goalie inputs, 100 and 64 of 200 matched uncovered saves returned centrally.
  Shooter evidence, original outcome and cover probability stayed fixed. Covered saves
  and misses skipped the direction read.
- Twelve held-out seeds 38120–38131 per arm, three opponent depth settings and the original
  synthetic lineup pair. Change one home skill for all applicable players to 65 [53,77].
  No other vector values are supplied. No clock overruns occurred in these 72 games.

| Arm                    | Both teams goals / shots on goal | Even strength per 60 | Unequal strength per 60 | All play per 60 | Home central / uncovered saves |
| ---------------------- | -------------------------------: | -------------------: | ----------------------: | --------------: | -----------------------------: |
| Legacy fallback        |                         71 / 639 |         5.12 / 50.30 |           10.47 / 65.44 |    5.83 / 52.43 |                       74 / 188 |
| Snap accuracy          |                         63 / 612 |         4.42 / 48.33 |            9.45 / 59.08 |    5.17 / 50.21 |                       75 / 184 |
| Snap power             |                         81 / 643 |         5.76 / 49.72 |           12.27 / 73.65 |    6.64 / 52.72 |                       80 / 185 |
| Slap accuracy          |                         72 / 637 |         5.12 / 50.30 |           10.47 / 65.44 |    5.91 / 52.26 |                       74 / 188 |
| Slap power             |                         70 / 633 |         5.28 / 49.81 |            9.24 / 70.34 |    5.78 / 52.25 |                       70 / 178 |
| Goalie rebound control |                         68 / 638 |         4.77 / 49.94 |           10.12 / 67.62 |    5.62 / 52.75 |                      102 / 189 |

Rates pool goals and shots for both clubs over actual phase minutes. Unequal strength
includes shorthanded attempts. Empty nets are excluded from both strength columns and
included in all play. Each arm has only 1–2 empty-net goals. No shootout awards count.
The changed goalie made 189 qualifying direction reads. Snap and slap sample sizes were
only 50–58 guarded non-goal unblocked attempts per family on the home side. No arm reversed
the observed strength ordering of goal or shot rates. All paired whole-game goal and shot
differences have approximate 95% t intervals including zero. This small synthetic sample
does not establish equivalence, NHL plausibility or safety for activation. Do not refit
slopes on these results. Old lab records need their original version. No production
engine, viewer, save data or release package imports this experiment.
