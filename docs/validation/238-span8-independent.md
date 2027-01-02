# Span8 independent verification and integration handoff

Local opt-in QA only. No production registration, deployment, packaging or activation.
The ordinary engine remains 0.35.0. The only src delta relative to #402 is the
existing candidate's roster-assistant change from #396. It deserves separate
review before promotion. No new real data is part of this change.

## Pinned evidence

- Claude source 3820f62e48cd75b4c9b9ce2a3fc1b36b2a479b3a on cue7 389cb3e8.
  The first ten settings preceded the form amendment. The initial sixteen
  yielded no admissible setting. Commit 482b26d2 documented the seventeenth
  before its training run. 91444d86 froze it before holdout. 648b4767 added
  void-release accounting following the aborted start. No change to the engine
  or gate limits in that correction. The absence of earlier unreported results
  cannot be demonstrated from Git. This is a replication of the same holdout,
  not another independent sample. Previous failed trials remain rejected.
- Reproduced cue7 071586654c142ff3 (five causal failures out of six), then
  0.36.0-lab.span8-533291db50f32d0c (six passes and all 81 previous checks).
  Reran the exact panel and stress commands in 238-span8-results.md.
  All 18 printed estimates and intervals agree at printed precision. The
  two order checks pass, with neutral equal to missing in 4,096 games.
  This does not mean neutral reproduces stock. The two stress arms each
  have 1,024 pairs. Recomputing 256 league-level paired differences with
  1.969 critical value agrees with all ten reported intervals to 0.005
  percentage points. Mixed goals high bound is 2.224611%, rounding to 2.22%
  before rounding game-level results. PIM differences are −1.75% and −3.15%.
  Smaller past stress failures remain evidence, not proof of an effect.
- The three JSON files under 238-span8 are synthetic aggregate settings and
  results. The new target fixture contains the lab version and synthetic save
  grid. No roster rows, private vectors, user careers or images are included.

## Career run on #397

Local c06169ee55c05dcfdb6cbef8fb329d6049849893 on 4bec7678.
Full JS 1,742 passed. The QA build seals the actual lab snapshot and binds
the result digest before publishing the career. Native market privacy and
generated and supplied 32-club UI runs passed, including a game, reload
and reopening the rink. The generic transport script uses a different test
route. Use the generated runner below to test actual span8 restart.

node scripts/linkedCamp238.mjs --generated and the same runner with authorized
local roster and statistics directories. Seed 23844, four worker threads,
weekly calendar with automatic drafting and ordinary assistance. Separate
headless campaigns, no save edits, no extra roster consent. Both advanced
2026-09-16 through 2027-09-20, 64 exhibitions and 1,344 regular NHL games
each, playoffs, 224 draft picks, free agency and next camp. Generated had
2,730 worker jobs, 179 archived and 9 digest replays sampled. Supplied had
2,732 jobs, 186 archived and 10 sampled. Counts include other competitions.
No claim of a multi-season endurance study or fully watched season.

MoneyPuck.com 2025–26 5v5 local research only. 408 of 441 qualifying forwards
and 223 of 237 qualifying defenders matched conservatively. Only shot-volume
opportunity residuals, shrunk within position, affect the linked model.
Legacy priors are not measurements. No direct goalie measurement or shot
technique calibration. Generated profiles are fictional. Primary distribution
and stopping are benchmarks. Learning and leadership for skaters and goalies
refer to existing coaching, position practice, mentoring and letters. No new
match modifier or extra staff bonus.

## Current candidate on #402

Replay-only main increment 3d78ff1f30e823ccfd9d55fc02cb617225e0b23f.
Unchanged match module, generated version and season logic. No repeat of the
two long careers on this increment. Lab reader authenticates envelope, version
and current digest before calling the shared verifier. The alternate opening
route stays inside the locked adapter so the viewer never receives its vector.
Run node scripts/buildCareer238.mjs --span before the following.

- node scripts/close238/spanOpening.mjs exercises two accepted opening orders
  after frame zero and a later timeout. Scripted digest 1:03ead91dcf3819e2
  differs from filed 1:73ac3c6d76384c0b. The latter and first frames replay
  exactly. Wrong digest and writes to the recording are rejected.
- node trials/sprint238/run.mjs with clean v1.0.4 worktree and optional local
  CHAYKA_QA_TABLES and CHAYKA_QA_RATES. Two Electron processes write and read
  four disposable recordings. Neutral, migrated schema 17, v1.0.4, supplied
  replayed 41,466 / 41,298 / 45,862 / 41,221 frames, original digests, accepted
  and rejected commands, seek and nonblank rink. First probe used obsolete
  vector v2 for a control. Now uses the sealed vector version. Also ran
  scripts/careerScreen238.cjs with and without tables and
  tests/electron/marketVisibility.cjs --span in isolated Electron profiles.
- node scripts/spanShootout238.mjs, seed 9286002, four attempts, 4–3, watched,
  worker-style result and restored recording agree excluding routine passes.
  Shootout conversion still uses broad ratings. This checks compatibility only.
- node scripts/jointMatrix238.mjs --span, seeds 9285001–3. 42 keys, 36 match
  routes, 35 with nonzero inputs read, 30 changed game reports. Three accuracy
  channels, skater composure and glove did not flip those games. Goalie composure
  needed a controlled late pressured cover. Separate opportunities in sight,
  posture, contactCheck238, readsCheck238 and sprintProbe238 establish responses,
  not equivalent importance or real calibration.
- node scripts/close238/spanRelease.mjs, mirrored 40-foot shot, no blocks,
  matched 2,000 uniform thresholds per condition. Each release family produced
  1,279 / 1,290 / 1,302 on net at skill 40/50/60 with broad 75. At skill 50
  and broad 65/75/85 counts were 1,233 / 1,290 / 1,347. No unrelated family
  response. Legacy influence still dominates (5.70 vs 1.15 percentage points).
  First sprint probe used the obsolete second draw and immediate save outcome.
  Span8 uses the first draw and accepts an on-target pending flight, which is
  distinct from a save. No physical rule was changed.

Remaining audit priorities are legacy dominance, real evidence breadth, goalie
height assumptions, shootout scope and wider career seeds. No package test.

Final #402-based validation passed npm run check, 1,743 JS tests and a
partly overlapping 131 focused checks including the 33 pinned 0.35 recordings.
Matrix output matched the #397 run byte-for-byte. The standalone scripts above
are not included in those counts.
