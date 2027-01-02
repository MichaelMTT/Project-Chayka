# Private synthetic skill integration, second checkpoint

Run node scripts/sprintBuild238.mjs before any command below. This generates a disposable engine graph under trials, outside the app registry. Version 0.36.0-lab.sprint.1-6e51f5333b83a31e. Rebuild in separate checkouts for different experimental versions. No durable compatibility promise for an earlier lab build. Released recordings still use their original readers.

The calendar bridge defaults to unknown. A cohort is an explicit choice for synthetic players in an original league. Real, imported or unlinked players receive unknowns. A fixed career seed and player ID keep each fictional offset stable across games. These symmetric offsets are stress inputs, never estimates for a real player.

## Reproduction

- node scripts/sprintGate238.mjs --fresh checks 33 historic neutral games, then 48 stock and intervention pairs over eight synthetic leagues (one playoff rules game each). The first three setups supply six single-input trials per match key, using two directions on the home side. They overlap the panel. A read is a code visit, sometimes a repeated movement frame. Report counts compare the full headless result without version metadata.
- node scripts/sprintProbe238.mjs isolates five skater decisions and checks four new pairs per key. Net-front and slap accuracy moved controlled decisions only. Slap power can change travel time without changing the final score.
- node scripts/sprintGoalieContexts238.test.mjs checks post-save control and movement. A fictional left-catching convention separates glove and blocker. Height is authored after the save outcome. It cannot predict whether the shot went in. The endurance proxy is elapsed on-ice time. Pressure on a goalie deciding to cover was rare, with only one visit across 48 games.
- node scripts/sprintReview238.mjs checks benchmarks, privacy and imported fallback. The six dashes denote skater primary assists and goalie stopping at all strengths, plus learning and leadership for both. Existing plan, mentorship and letter evidence determine a single review prompt. There is no new development bonus. Only viewer-scoped disclosed estimates can fill the four pillars and role ranges.
- node scripts/sprintCalendar238.mjs uses a worker through calendar advance, round-trips the career each week and checks stored game packets. Two eight-club 28-game careers at one seed exercise migration fallback versus fictional inputs. These are small-world end-to-end tests.
- node trials/sprint238/run.mjs runs a disposable Electron profile and accepts an optional historical fixture directory argument. It compares accepted and rejected live commands with worker playback, then saves, restarts and seeks.

## Fresh sensitivity panel

Mean paired changes per game with approximate 95% margins across eight league means were goals -0.17 +/- 1.11, shots -1.71 +/- 5.15, stock entries +1.06 +/- 4.01, hits -1.27 +/- 1.92 and penalty minutes -0.56 +/- 4.35. Stock entry counts include unsuccessful attempts. These widths cannot establish balance or equivalence.

Skill | Reads across 48 games | Nonzero single-input reads | Reports changed out of six
---|---:|---:|---:
skater.wristAccuracy | 2641 | 148 | 2
skater.wristPower | 2641 | 151 | 4
skater.snapAccuracy | 866 | 54 | 1
skater.snapPower | 866 | 55 | 1
skater.slapAccuracy | 713 | 50 | 0
skater.slapPower | 713 | 45 | 2
skater.shotVolume | 39749 | 2201 | 3
skater.primaryDistribution | - | - | -
skater.passing | 63041 | 3583 | 6
skater.puckControl | 30082 | 1570 | 5
skater.faceoffs | 7480 | 391 | 3
skater.offensiveAwareness | 121058 | 6506 | 0
skater.gapControl | 127937 | 6354 | 6
skater.stickChecking | 30082 | 1541 | 4
skater.interception | 13231 | 755 | 3
skater.blocking | 3290 | 177 | 2
skater.netFront | 729 | 50 | 0
skater.defensiveAwareness | 4792 | 278 | 0
skater.speed | 1565569 | 83858 | 6
skater.acceleration | 62857 | 3415 | 6
skater.agility | 2049489 | 109321 | 6
skater.endurance | 19985129 | 1076975 | 6
skater.strength | 782 | 48 | 1
skater.balance | 1966 | 91 | 4
goalie.outlet | 2131 | 118 | 6
goalie.puckHandling | 22764 | 1291 | 6
goalie.stopping | - | - | -
goalie.glove | 77 | 4 | 0
goalie.blocker | 37 | 4 | 4
goalie.lowCoverage | 1140 | 63 | 2
goalie.reboundControl | 1703 | 128 | 1
goalie.positioning | 1621929 | 84455 | 6
goalie.tracking | 16818 | 1007 | 6
goalie.lateralSpeed | 1418927 | 76525 | 6
goalie.recovery | 16491 | 1214 | 6
goalie.endurance | 921076 | 51177 | 6
skater.composure | 4676 | 284 | 1
skater.learning | - | - | -
skater.leadership | - | - | -
goalie.composure | 1 | 0 | 0
goalie.learning | - | - | -
goalie.leadership | - | - | -
