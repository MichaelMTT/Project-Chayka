# Offline ratings checks (#238)

These scripts use synthetic examples in Git. The game does not load them. Keep licensed observations, provider IDs and extracts outside the repository. Credit [MoneyPuck.com](https://moneypuck.com/data.htm) for any local use of its permitted listed season summaries. Respect the source terms. No download is required.

Run the reproducible checks with `node --test tests/js/faceoffPilot.test.cjs tests/js/faceoffIntervals.test.cjs tests/js/roleFitPilot.test.cjs tests/js/contextFitPilot.test.cjs tests/js/roleDisclosure.test.cjs tests/js/roleContrast.test.cjs tests/js/goalieEvidence.test.cjs`.

## Draws

Use one row per season and anonymous player ID with year (season start), wins, attempts, league (NHL), situation (5on5) and position (C). Use the same regular-season scope across years. Run `node scripts/faceoffIntervals.mjs path/to/private.json 2026` to score a held-out season. Train only on earlier seasons. Compare coverage, width and interval score together. Small groups pool earlier residuals or withhold an interval. Holdout attempt counts condition the evaluation and are unavailable at opening night. A partial year is a separate endpoint. Append the argument `preseason` to project full-season attempts using only earlier workload and one peer season of shrinkage. Both modes score returning centres with at least 75 draws. The cohort counts distinguish missing rows within the selected scope from returning centres below the threshold. Absence alone does not establish retirement or a move. Stratify by team and workload. Team labels cannot identify individual opponents or linemates.

Keep the conversion offline until prospective calibration supports the skill scale. Do not infer pass accuracy from primary assists, acceleration from speed, endurance from distance or wrist power from an unlabeled maximum. Prior to engine adoption test individual mechanisms against matched opponents and deployment in a separate version and preserve old replay setups.

## Role evidence

Provide only dated visible observations with supported bounds. The four derived sections are Offense, Defense, Physicals and Intangibles. Missing evidence stays unknown. External listings with broad positions cannot establish a precise role. Do not infer personality scores from names, birthplace or a narrative interview. The contextual comparison expects eligible options for the same slot. It can abstain. Suggested fits do not change skills or execute transactions. Category and role scores are never additional simulation bonuses.

## Reliability checks

Use `node scripts/faceoffIntervals.mjs path/to/private.json 2025 preseason --cross-fit` for an earlier-season calibration that also removes the evaluated centre from every earlier residual fit. Keep their own earlier draws in their individual forecast. Report both exposure bands (200ï¿½599 and 600+ weighted prior draws), excluded players, interval width and score. A fold without 60 calibration observations withholds the stratum result. Neither repeated players on shared teams nor adjacent, overlapping seasons are independent trials.

Use `node scripts/goalieEvidence.mjs path/to/anonymous.json 2025` for the five-on-five goalie diagnostic. Compare the pooled reference to individual estimates on identical returning goalies with at least 300 earlier shots and 150 later shots. Shots on goal and goals allowed are recorded counts. Expected goals are a model input on unblocked attempts. The difference per 100 shots on goal can reflect team and deployment context. It cannot establish a specific goaltending technique or justify an ability grade.

Role checks compare contrasting player profiles with the same category range, change only teammate or opponent observations, and verify that missing or overlapping evidence can prevent a recommendation. These checks cover the offline functions. A live caller would still need to authorize observations, preserve dated evidence and validate calibration.

## Evidence available to the offline adapter

`attributeEvidence(snapshot, subject, asOf)` consumes one authorized, normalized regular-season NHL five-on-five snapshot. An upstream reader must authenticate the source, validate the schema, assign a season start year and observation cutoff, and verify the one-to-one identity link. Use opaque local identifiers. A name match alone is insufficient. The sample code does not authorize a source, resolve a live career player or grant a viewer access.

| Target                             | Available now                                                                                | Limits and further evidence                                                                                                                                                     |
| ---------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shot volume                        | Individual attempts per 60 from recorded seconds, shots on goal, misses and attempts blocked | Require the three counts to reconcile. Self-created chances need possession, passes and deployment context.                                                                     |
| Goalie workload and results        | Dedicated five-on-five shots on goal, goals against, observed save fraction, time on ice     | Never reconstruct from all-strength totals or a field labeled unblocked. A contextual expected-goals residual per 100 recorded shots depends on the model and team environment. |
| Draws                              | Separate centre pilot with recorded wins and total draws                                     | Player-excluded preseason intervals missed their nominal 95% coverage in both historical checks. Return and deployment selection remain. No conversion to ability.              |
| Wrist, snap and slap shooting      | Aggregate outcomes only                                                                      | Require labeled attempts by type and their outcomes, speeds and locations with sample sizes. No shot-specific power or accuracy from aggregate outcomes.                        |
| Skating and physical skills        | Workload only                                                                                | Speed needs timed tracking, acceleration needs a velocity time series, and agility needs direction changes. Ice time does not establish endurance or strength.                  |
| Passing, awareness and Intangibles | No direct grade                                                                              | Passing needs opportunities and outcomes. Awareness requires context-adjusted decisions. Keep personal traits unavailable without independent dated evidence.                   |

In the normalized input, `shots` means shots on goal by a skater or faced by a goalie. All ice time is in seconds. The skater volume denominator is seconds divided by 3,600. For goalies use the source's dedicated `ongoal` field and retain expected goals only as modeled context. Require a named model and a verified count of modeled opportunities covering at least the recorded shots. Negative, absent, out-of-bounds or nonfinite expected goals leave that metric unavailable.

The 300-minute skater and 300-shot goalie thresholds mark workload for descriptive analysis only. They do not imply predictive confidence. The adapter returns null grades even above threshold. Keep source rows, identifiers and private comparisons outside Git. Use `node --test tests/js/attributeSnapshot.test.cjs` to verify the boundary on synthetic examples.

## Neutral fictional reference and role comparison

Run `node --test tests/js/fictionalReference.test.cjs tests/js/contextFitPilot.test.cjs`. The offline reference uses only internally generated opening rosters (eight clubs each, seeds 8201 to 8208). A second panel (9201 to 9208) checks the central 90% empirical bands separately by position and skill. This tests the generator against itself. It cannot validate NHL skill levels, forecast development or assign an individual grade. The reference has no link to an active career and never fills gaps in reports.

Each role uses a weighted average of supported bounds, rounded outward. Sniper emphasizes shooting, Playmaker emphasizes passing, and Shutdown increases the weight on defensive skills for defencemen. Two-way requires draw evidence at centre. Goaltending has one template and no implied preference between goalie styles. A sorted first entry establishes a distinct fit only when its lower bound exceeds every other supported upper bound and all alternatives have evidence. Even-strength skater comparisons require a skater as both teammate and opponent. Power-play comparisons omit opposing observations and penalty-kill comparisons use the deployment alone.

These weights remain illustrative. Nothing in the diagnostic modifies game ratings, the simulation, role assignments or saved careers.

## Source boundaries

Credit [MoneyPuck.com](https://moneypuck.com/data.htm) for the NHL regular-season summary definitions and any results using its data. Respect the permitted non-commercial scope. The CLI expects normalized anonymous inputs prepared separately. Include the source credit alongside any results you retain.

The [SCORE NHL Shots educational example](https://data.scorenetwork.org/hockey/nhl-shots.html) by Ron Yurko, collected using Dan Morse’s hockeyR, illustrates why a description field is unsuitable for comparing shot accuracy when missing labels depend on the outcome. No player matching or model fitting uses those descriptions. Neither dataset is included here.

## Attribute catalogue v1.0.0

`scripts/skillCatalogue.mjs` lists 27 skater and 15 goalie definitions. IDs include the position group. Retain IDs across revisions and increase the major version for changes in meaning or units. The validator accepts the complete current version in any row order. It rejects added fields, missing definitions and substituted requirements. The game never reads this catalogue.

The source field describes the observation required. For unsupported entries it is a proposed measurement protocol only. Sample minima are candidate screening rules, without a claim of statistical sufficiency. Count distinct opportunities for one verified identity, season, position and comparable deployment. Reject duplicates, unknown denominators, unavailable dates, incompatible units and mixed contexts upstream. An unknown stays unknown. `reviewSample` only checks declared metadata and workload. It cannot authenticate sources or generate ratings.

| Diagnostic | Workload | What the evidence permits |
| --- | --- | --- |
| Shot volume and primary distribution | 300 five-on-five minutes | MoneyPuck.com season counts per 60 minutes can inform position-specific forecasts. Report the interval from a separate calibration season and evaluate on later returning players. |
| Faceoffs | 200 credited draws | Report observed wins over attempts with sampling uncertainty. Matchups and deployment limit prediction. |
| Goalie stopping | 300 five-on-five shots faced | MoneyPuck.com saves over shots on goal with sampling uncertainty. This is a pooled benchmark for checking component models. |

For observed fractions start with a 90% Wilson interval and check sensitivity to clustering by game and opponent before relying on it. For forecasts compare against a prior position mean, shrink small workloads toward that mean, and report coverage, width, bias and error by position and workload. Keep a separate future season for evaluation. If a forecast loses to the baseline, withhold the individual estimate. Shot volume was more stable than primary assists in the initial returning-player comparison. Defence primary assists failed that baseline. Survivorship and shared teammates limit inference.

### Why other skills stay unknown

- Aggregate shots lack reliable shot-type labels, tracked release speeds and comparable attempts by type and location. A high shot count cannot distinguish wrist, snap and slap accuracy or power. Goal rates also reflect shot selection and opposition.
- Primary assists mix linemates, opportunities and finishing. They do not identify pass execution. Awareness requires decisions observed against available alternatives and role or system context.
- Top speed does not measure acceleration or agility. Those require timed starts and matched turns. Total distance cannot isolate endurance. Contact counts cannot isolate strength.
- Aggregate goalie workload and expected goals cannot separate glove technique, screening, angle or rebound control. A modeled rebound probability is not an observed rebound destination.
- Intangibles need repeated dated evidence and validation. Fictional coaching histories can support a future simulation experiment. Never assign personality from a name, nationality, interview line or captaincy. No real-person trait inference is supported.

Mechanisms describe future experiments only. Test one attribute at a time with matched seeds, negative controls and frozen historical replays. Keep performance benchmarks out of the engine when testing their component mechanisms. Role templates and category summaries stay separate from potential and skill definitions. Wider evidence intervals express less confidence even for an equally strong player. Missing inputs must never be filled from role labels, private skills or country. The synthetic role comparisons use the existing broad-input pilot and do not translate catalogue observations into grades.
