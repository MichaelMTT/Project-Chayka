# Paired movement and stick checking sensitivity

Offline only. See the predeclared 238-deviation-protocol.md (12979085) and the isolated
stride tests. No reading of actual scouting grades or new save fields. Six synthetic
leagues, four distinct fixtures per league. All arms reuse the same 24 setups. Counts
include live overtime and exclude shootout tallies. Do not infer per-minute rates.
A changed random branch can change all subsequent events.

Run on Node 24 with the working directory set to the repository root.

```sh
node scripts/deviationPanel238.mjs > panel.jsonl
node scripts/deviationPanel238.mjs --quality-checks > checks.jsonl
node scripts/deviationSummary238.mjs < panel.jsonl
node scripts/deviationSummary238.mjs checks.jsonl < panel.jsonl
```

The summary reports totals, paired mean changes per game and descriptive 95% half
widths from six league means (t multiplier 2.571). High minus low rows omit totals.
Energy is a mean across third-period on-ice skater ticks for both teams. Divide its
total by 24. Exposure warnings go to stderr. Each arm replays the first serialized
setup with the same treatment, comparing the motion/event/score digest and metrics.
A separate stock run checks that first reference digest. No production registration.

## Skating

Each low/high arm affects home skaters. Speed cap changes by 5%, straight push grip
by 10%, and turning grip by 10% while preserving turn speed. Combined selects at
most one change per tick. Changed strides per game averaged 14,170/10,161 speed,
560/511 acceleration, 19,290/17,460 turning on the respective low/high single arms.
Those counts depend on ensuing play, so are not independent samples.

Stock averaged 5.25 goals, 55.83 shots, 173.50 entries, 31.96 hits, 7 penalty events,
15.58 penalty minutes and 65.75 third-period energy. Values below are paired changes
except for the period goal totals and the count of games reaching overtime.

| Probe | Goals | Shots | Entries | Hits | Energy | Penalties | PIM | P1/P2/P3 | OT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Stock | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 35/48/41 | 3 |
| Speed low | 1.13 | 0.79 | -0.13 | 3.38 | 0.16 | -0.75 | -1.71 | 49/51/50 | 4 |
| Speed high | 0.21 | 3.38 | -0.71 | 3.29 | -0.16 | -0.67 | -1.88 | 39/39/53 | 5 |
| Acceleration low | 0.04 | 0.71 | -1.25 | 4.29 | -1.12 | -0.17 | -1.67 | 42/34/51 | 4 |
| Acceleration high | 0.79 | 2.58 | 0.58 | 3.71 | -0.59 | 0.21 | 0.08 | 40/46/58 | 2 |
| Turning low | 0.67 | 4.25 | -3.42 | 1.33 | -0.89 | -0.63 | -0.50 | 50/37/55 | 2 |
| Turning high | -0.04 | 2.00 | -0.50 | 1.04 | -1.44 | -0.50 | -0.71 | 43/46/35 | 5 |
| Combined low | 1.13 | 3.88 | -1.75 | 4.08 | -0.03 | -1.58 | -4.33 | 46/57/50 | 3 |
| Combined high | 0.54 | 3.17 | 0.96 | 4.75 | -0.13 | -1.04 | -3.33 | 49/47/41 | 6 |

Combined high minus stock had entry difference +0.96 +/- 3.35 and hits +4.75
+/- 5.47. Combined low had -1.75 +/- 5.52 entries and +4.08 +/- 5.99 hits.
The X3 entry deficit did not recur at this scale. Neither hit interval demonstrates
equivalence within three. Turning low shots rose 4.25 +/- 1.69. Six clusters and
many comparisons leave substantial uncertainty. Park all arms. Do not retune here.

## Checking

The earlier 40-pair fixed-65 reduction of 1.13 goals/game did not replicate.
In these 24 fresh pairs a fixed 65 caused 539/6,296 successful challenges versus
941/6,408 for fallback. Scoring rose by 0.58 +/- 1.07, including 0.29 +/- 0.48
opponent goals per game. A fixed grade collapses roster differences. Park it.

The original +/-8 arms start at listed defence, which differs from the engine's
post-curve quality. They moved goals by -0.33 and +1.13. An unchanged listed
grade failed digest parity. Replacing it with played(ratings, position).defence
matched the complete control digest, report, shifts, contests and foul records.
A separate diagnostic repeated only the 48 +/-8 games around that corrected input.
These use the same fixtures, so they do not add independent validation. Position
and fatigue still apply once. Vector values are bounded to 2 through 98.

Low produced 747/6,285 disruptions and high 1,055/6,276. High minus low gave
+12.83 +/- 2.94 disruptions, +0.04 +/- 2.21 total goals, +0.42 +/- 1.24 away
goals and -1.17 +/- 5.19 away shots per game. The challenge mechanism responds.
A downstream scoring effect remains unresolved. Retain no balance adjustment.

All 336 distinct arm-games reconciled slot time. Five releases had different
occupants from the earlier time-credit sample (stock fixture 0, speed low 2,
acceleration low 3 and 22, turning low 14). No recorded post-horn tick. Keep
actual release identities separate. No full-season, native experimental replay
or real-player validation is implied.

The stock draw regression separately fixes taker identity and isolates resolution
from unrelated ratings. The endurance microtest starts from observed simulated
per-tick energy loss in a controlled 40-second shift, varying only that loss by
5% while preserving rest, teammate/goalie state and maximum energy. It is a
counterfactual, not a new integrated game attribute.
