# Release attribution and skill inputs (#371, #238)

Offline experiment `0.36.0-lab.release.1` on the 0.35.0 session, synthetic games only.
Run `node --test tests/js/releaseLab371.test.cjs`. No production registration, career data,
viewer changes or player grades. The adapter guards the baseline version. Re-pin its imports
to the frozen dependencies before changing the default engine.

## Unit of analysis

Capture immutable participants on both teams, keeper status, score, strength, geometry,
clock, shot type and raw pressure at fire. Join by shot flight to the final event ID within
one game. Discard non-shot launches (including a puck too late to reach the net) and fail
on unresolved, duplicate or mismatched shot events. A resolution frame can include a line
change or goal restart. It is unsuitable for release credit.

| Synthetic fixtures | Attempts | Blocked | Empty unblocked | Guarded unblocked | Missing shooter at resolution | Any release skater missing |
| ------------------ | -------: | ------: | --------------: | ----------------: | ----------------------------: | -------------------------: |
| Original 14        |     1510 |     331 |               5 |              1174 |                           316 |                        460 |
| Situations 19      |     2141 |     469 |              15 |              1657 |                           425 |                        621 |

All 3,651 attempts count toward shot attempts. Exclude 800 blocks from unblocked totals and
report 20 empty-net unblocked attempts separately. Guarded attempts include 1,018 misses,
1,627 saves and 186 goals. Goalie on-target workload is 1,813 shots. The 2,831 guarded unblocked
attempts carry 187.67 neutral expected goals vs 189.40 recorded. These selected games establish
attribution and arithmetic only. The reference holds the shooting/keeper edge at -5.5, uses
raw pressure before Power, removes goalie coaching and preserves strength, side, rebound,
breakaway, geometry and shot type. It still reflects the situations players created.
Never overwrite tape xG or use this diagnostic as independently trained xG.

## Skill envelope v1

A JSON input identifies one roster skater and one synthetic delta within ten effective points.
It replaces one read per qualifying decision in memory and restores the original before
downstream reads. Never add role fit, overall, category scores or a second ability multiplier.
The old engine retains its existing abilities. Before adoption a dedicated skill would replace
the corresponding generic term. No global skill reassignment is tested here.

| Input             | Isolated decision                   | Negative ten / baseline / positive ten, same 100 uniforms |
| ----------------- | ----------------------------------- | --------------------------------------------------------- |
| skater.shotVolume | willingness to shoot given a look   | 7 / 10 / 12 shots                                         |
| skater.blocking   | in-lane block check, excluding tips | 58 / 63 / 68 blocks                                       |

The grid is deterministic threshold coverage. On equal branches downstream shot evidence
must match. Seed 37101 exercises JSON round trips and the complete command adapter. Shot
selection changed the game over 15 checks. The single eligible blocking check did not flip.
Once a decision diverges, whole-game RNG paths cannot be treated as paired decisions.

## What can advance

Of 42 catalogue entries, 24 skater and 11 goalie routes target match decisions, six target
scouting, development or morale and one is a benchmark. Only these two skater routes have
this shared intervention interface. Zero new grades are approved for play.

- Faceoff outcomes and goalie stops have direct outcome counts. Opponents, usage, shot quality
  and workload constrain interpretation. Opening faceoff intervals undercovered and pooled
  stopping remains a benchmark.
- Shot volume and primary distribution have contextual proxies. Shot volume per opportunity
  does not identify independent chance creation. Primary assists have weaker predictive support.
- The remaining 38 lack supported individual measurements here, including blocking technique,
  shot-type accuracy and power, skating components and personality. Synthetic priors can drive
  controlled fictional scenarios only. Missing observations remain unknown to scouts.

Next collect complete shifts including zero-shot intervals, strength, venue, score state,
zone starts and goalie pulls, reconcile exposure with ice time and line changes, and separate
EV, PP and PK. Require permitted multi-season coverage, stable IDs and held-out improvement
over usage and team baselines with workload-stratified uncertainty before fitting impact or
assigning grades. Unblocked-only data cannot establish all attempts or shift exposure.

Before activation require an independently frozen replay dependency graph, old receipts and
33 fingerprints, versioned save and input reconstruction, native playback and scouting/offer
privacy tests, then independent single-effect controls and a held-out multi-lineup season
panel for usage, score, chances, saves, penalties and fatigue. A passing diagnostic alone
does not authorize switching the game engine.
