# Defensive pathways and viewer contract · lab.skills.3

Local follow-up to the .2 lab. This branch has no application imports of the experiment.
Keep the recording, vector, command tape, version and dependency pin together. Missing or
unknown inputs select the stock path. Use Node 24 to run
`node scripts/defencePanel238.mjs` and
`node --test tests/js/vectorLab238.test.cjs tests/js/viewSkills238.test.cjs`.

## One contested action per mechanism

- At a stick challenge substitute checking and puck retention in the two opposing skill
  slots. Stick, Hands, Edges, pressure, fatigue and assignment keep their original places.
  No effect on hit odds, fumbles away from pressure or the conditional foul roll.
- At a pass inside reach replace the defence term once for the lane read. Keep velocity,
  accuracy, receive skill, tactics and the later control-or-deflect roll separate.
- A goalie facing controlled opposition in the defensive zone tracks the geometric pre-shot
  target. The synthetic lag fraction is (99 minus quality)/200 of the gap to that target.
  No change to leg speed, shot-in-flight targeting, a pulled net, goal odds or rebound
  control. This is a target test. It does not prove that moving closer improves saves.
  Low pad coverage requires a pre-outcome shot-height signal. Tracking through traffic
  needs a separate screen and reaction model. Both stay outside this version.

On 200 matched draws at inputs 60 and 90, stick disruptions went from 13 to 34,
carrier losses from 34 to 13, and lane disruptions from 38 to 62. Matched equal
increases to both sides cancelled. A disruption can leave the puck loose. It does not
guarantee possession. The goalie target gap on one angle went from 0.367 to 0.085 feet.

## Separate full-game check

Seeds 38240–38251 with three opponent depth variants and one lineup pair. Apply 65 [53,77]
to one skill for all eligible home players per arm. Check reads against actual opportunities,
including the opponent's check count for home retention. No tuning. Each row covers 12 games.

| Arm          | Relevant outcome / opportunities                            | Total goals | Shots on goal | Penalty events |
| ------------ | ----------------------------------------------------------- | ----------: | ------------: | -------------: |
| Legacy       | 457/3353 checks, 508/3155 losses, 335/1329 lane disruptions |          80 |           664 |             87 |
| Checking     | 293/3216 checks                                             |          85 |           631 |             76 |
| Retention    | 600/3040 losses                                             |          85 |           661 |             59 |
| Interception | 256/1473 lane disruptions                                   |          95 |           679 |             69 |
| Positioning  | 10250 controlled target updates                             |          72 |           617 |             81 |

The paired retention-minus-control penalty difference was -2.33 ± 2.07 events/game
(approximate 95% t half-width, 11 degrees of freedom). This is a safety signal among
multiple comparisons. Fewer failed challenges can reduce penalty opportunities even
with the same conditional foul rule. Event counts alone cannot identify mediation.
Goal and shot differences include zero in all four paired comparisons. No zero-clock
overrun or release-group mismatch occurred. Further validation requires fresh teams,
replicated scenarios, failed checks and fouls per failure before any policy change.

## Viewer-only projection

`viewSkills238.mts` accepts a viewer, player, position, as-of date and already disclosed
scout intervals. The upstream authorizer must control those keys and visibility. Never
feed this projection raw skills, hidden ratings or priors. Versions, timestamps and
position must match. The prototype accepts observations no older than 365 days.
Latest visible observations win. Same-day disagreement uses the enclosing interval.
Unknown, future, stale or incomplete information cannot fill another skill.

Display four nullable ranges (Offense, Defense, Physicals and Intangibles), each the
outward-rounded equal-weight average over supported members with full coverage. Exclude
context-only measures and non-centre draws. Show each eligible skill as Unknown or Scout
estimate with date and range. Position-specific role weights read the same disclosed
ranges independently. Missing components cannot redistribute weight. Sort by lower bound
with stable ties. These ranks measure estimated fit only. No overall adjustment, player
development, CPU deployment, UI or scouting persistence changes. The synthetic equal-overall
wings have identical pillar means but opposite first choices for Sniper and Playmaker.

Of 42 catalogue entries, 14 have experimental match paths (including parked passing),
21 more have match mappings without vector activation, six are outside match decisions
and one is a goalie performance benchmark. None is approved for live grades.

## Penalty decomposition after f833475

Run the offline diagnostic with Node 24 via
`node scripts/foulPanel238.mjs` and `node scripts/foulPanel238.mjs --fresh`.
The second command intentionally exits nonzero if **any** game has a release-group
change, a sheet mismatch or a post-horn tick. Read the retained results before
the assertion. These are diagnostics, not tests that demand a particular score.

A lost stick check has a separate foul roll. Its threshold still uses closing,
physical orders and the existing defence term. Control affects access to that roll.
The observer reuses the same uniform. Expected roll hits are the sum of thresholds,
including rolls that could be suppressed by a pending call. Served calls track
the identity of the exact queued object, so a washed-out minor gets no credit.
Other events are the residual of total penalty events after served stick calls.
The matched failed-check test fixes both a foul and a clean miss across opposing
60/90 and 90/60 inputs and checks identical thresholds, calls and RNG consumption.

In the original 12 pairs, retention at 65 reduced away failed challenges from
2,647 to 2,440. Expected away roll hits moved only 19.08 to 17.78. The total
87 to 59 decomposes into away served stick calls 29 to 14, home 16 to 20,
and all other events 42 to 25. Differences later in the game include divergent
random paths. There is no evidence for changing the conditional foul constant.

### Fresh games

Forty held-out matchups from generated leagues 518 through 521, seeds 512010
through 512049. Each played stock fallback plus four independent home-only
substitutions of 65 with fictional interval 53 to 77. No tuning, adaptive tactics,
playoffs or injuries. Intervals are descriptive paired t half-widths across
games. Participants recur within leagues. Do not infer league-wide equivalence.

| Arm | Penalty events | Change/game (95% half-width) | Goals | Shots |
| --- | ---: | ---: | ---: | ---: |
| Fallback | 266 | 0 | 261 | 2414 |
| Checking | 258 | -0.20 +/- 1.15 | 216 | 2256 |
| Retention | 253 | -0.33 +/- 1.19 | 252 | 2220 |
| Interception | 249 | -0.42 +/- 1.18 | 226 | 2292 |
| Positioning | 265 | -0.03 +/- 1.35 | 225 | 2274 |

Retention reduced failed away checks 9,100 to 8,760 and expected roll hits
65.42 to 63.04. Served away stick calls rose 58 to 60. Home stick calls moved
62 to 59 and other events 146 to 134. The earlier large penalty drop did not
replicate. Checking goals fell 1.13 +/- 0.86 per game. Checking and retention
shots fell 3.95 +/- 3.17 and 4.85 +/- 3.91. A constant input also changes average
team quality, so this does not isolate calibration or causality at game scale.

All 200 games reconciled slot credit. The strict exposure guard failed three times.
At tick 7478 of 512032 (retention), a returning skater took the releasing group
from 3 to 4. At tick 32497 of 512035 (positioning), the corresponding change was
4 to 5. Use the actual release group rather than the earlier ice-time group.
At tick 26314 of 512039 (positioning), period two restarted at zero for one
tick with no shot. This known stock hazard remains excluded from legal exposure.
Do not activate these skills or change the old engine based on this panel.
