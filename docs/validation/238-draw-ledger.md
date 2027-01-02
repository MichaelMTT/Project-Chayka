# Draw204 coverage, synthetic perturbations

Seeds 9353001–3, first game, one home skill at a time at 40/60 vs neutral 50. Reads count nonzero lookups, including repeated frames. Changes are distinct whole reports out of six contrasts, not independent opportunities, effect size or direction. A zero cannot prove the mechanism is absent. No report is a real-player measurement.

| Skill | Pillar | Reads | Changed / 6 | Actual use | Supplied career |
|---|---|---:|---:|---|---|
| skater.wristAccuracy | Offense | 142 | 1 | Report changed — Family miss threshold, legacy dominant | Legacy fallback |
| skater.wristPower | Offense | 142 | 4 | Report changed — Family flight ticks | Legacy fallback |
| skater.snapAccuracy | Offense | 54 | 0 | Read only — Family miss threshold, legacy dominant | Legacy fallback |
| skater.snapPower | Offense | 54 | 0 | Read only — Family flight ticks | Legacy fallback |
| skater.slapAccuracy | Offense | 25 | 1 | Report changed — Family miss threshold, legacy dominant | Legacy fallback |
| skater.slapPower | Offense | 23 | 2 | Report changed — Family flight ticks | Legacy fallback |
| skater.shotVolume | Offense | 2222 | 6 | Report changed — Shoot decision, plus legacy shooting | Optional model or fallback |
| skater.primaryDistribution | Offense | 0 | 0 | Benchmark — Primary assists / 60 | Evidence only |
| skater.passing | Offense | 3288 | 6 | Report changed — Pass error under pressure | Legacy fallback |
| skater.puckControl | Offense | 1682 | 6 | Report changed — Resist stick check | Legacy fallback |
| skater.faceoffs | Offense | 368 | 5 | Report changed — Draw threshold, not assignment | Legacy fallback |
| skater.offensiveAwareness | Offense | 3762 | 6 | Report changed — Support movement | Legacy fallback |
| skater.gapControl | Defense | 72 | 6 | Report changed — Defensive gap target | Legacy fallback |
| skater.stickChecking | Defense | 1544 | 6 | Report changed — Stick takeaway | Legacy fallback |
| skater.interception | Defense | 666 | 5 | Report changed — Cut a pass in lane | Legacy fallback |
| skater.blocking | Defense | 178 | 2 | Report changed — Shot lane block | Legacy fallback |
| skater.netFront | Defense | 142 | 6 | Report changed — Inside position in contact near net | Legacy fallback |
| skater.defensiveAwareness | Defense | 1146 | 6 | Report changed — Marking adjustment | Legacy fallback |
| skater.speed | Physicals | 81720 | 6 | Report changed — Near-cap speed | Legacy fallback |
| skater.acceleration | Physicals | 4000 | 6 | Report changed — Below-cap grip | Legacy fallback |
| skater.agility | Physicals | 112664 | 6 | Report changed — Turning | Legacy fallback |
| skater.endurance | Physicals | 1074102 | 6 | Report changed — Skating energy cost | Legacy fallback |
| skater.strength | Physicals | 57 | 1 | Report changed — Retention through body contact | Legacy fallback |
| skater.balance | Physicals | 102 | 4 | Report changed — Contact balance | Legacy fallback |
| goalie.outlet | Offense | 92 | 6 | Report changed — Lead a moving outlet target, possession gain unproven | Legacy fallback |
| goalie.puckHandling | Offense | 1364 | 5 | Report changed — Loose puck intervention | Unknown |
| goalie.stopping | Defense | 0 | 0 | Benchmark — Save fraction | Evidence only |
| goalie.glove | Defense | 71 | 2 | Report changed — Glove reach | Legacy fallback |
| goalie.blocker | Defense | 78 | 3 | Report changed — Blocker reach | Legacy fallback |
| goalie.lowCoverage | Defense | 396 | 0 | Read only — Low reach | Legacy fallback |
| goalie.reboundControl | Defense | 81 | 2 | Report changed — Rebound probability | Legacy fallback |
| goalie.positioning | Defense | 86286 | 6 | Report changed — Lateral angle target | Legacy fallback |
| goalie.tracking | Defense | 1951 | 3 | Report changed — Reveal delay and residual read error | Legacy fallback |
| goalie.lateralSpeed | Physicals | 73947 | 6 | Report changed — Sideways push | Legacy fallback |
| goalie.recovery | Physicals | 136722 | 6 | Report changed — Post-save posture and movement | Legacy fallback |
| goalie.endurance | Physicals | 46016 | 6 | Report changed — Movement load response, small effect | Unknown |
| skater.composure | Intangibles | 244 | 0 | Read only — Pressured release miss threshold | Unknown |
| skater.learning | Intangibles | 0 | 0 | Advice — Position practice or mentoring prompt | Evidence only |
| skater.leadership | Intangibles | 0 | 0 | Advice — Letter or mentoring prompt | Evidence only |
| goalie.composure | Intangibles | 0 | 0 | No opportunity — Late pressure cover decision | Unknown |
| goalie.learning | Intangibles | 0 | 0 | Advice — Mentoring prompt | Evidence only |
| goalie.leadership | Intangibles | 0 | 0 | Advice — Mentor prompt | Evidence only |

Generated players use stable fictional priors. Legacy broad ratings remain base inputs, with no second delta for an inherited or missing grade. Optional private MoneyPuck.com 2025–26 five-on-five shot volume is a shrunk opportunity proxy only, requiring a verified identity, position group, valid season and 300 minutes. No private inputs included. Benchmarks require actual reports. Advisory uses select at most one existing review prompt. Neither adds growth, leadership or morale bonuses. The paired panel measures aggregate results, not the accuracy of these traits. Shootouts still use the legacy formula.

Additional draw204 controlled checks (sprintProbe238.mjs): matched snap aim and pressure composure changed a miss to a pending attempt, with no composure change outside pressure. Snap power moved arrival by one tick at 5 of 48 distances. Low coverage 40 to 60 produced 98 extra stops across 2,700 fixed contacts, with no gains in other regions. Goalie composure changed a late tied cover decision at 16.5 feet with a first-period control. These are sensitivity checks, not calibrated effect sizes.
