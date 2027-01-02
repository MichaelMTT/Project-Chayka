# Career skill candidate review

## Scope and replay compatibility

The ordinary game still uses 0.35.0. The candidate is built only by running
`node scripts/buildCareer238.mjs` in a separate worktree. It writes an isolated
app under `trials/career238` and a test engine under `trials/sprint238`. Never
point a production profile at these builds. The sibling roster-assistant
change is reviewable separately. It affects roster management, not the engine.

The build verifies the frozen engine source graph and creates a content-specific
preview version. A private match packet stores vector version 3, keyed by
player and position group. Worker and watched games use the same route.
The archive stores the compressed additional inputs with a binding to the
game and command tape. Reopening checks integrity and version before playback.
The viewer receives an ordinary setup. Unknown preview versions must fail
closed. Keep the exact lab sources for each experimental recording.
Legacy recordings continue through the existing engine registry.

## What is actually measured

No new attribute is an independently measured NHL skill grade. The optional
private research adapter uses authorized MoneyPuck.com five-on-five shot
counts and exposure, with a matched player identity and minimum workload.
Only skater shot volume can receive a modeled residual for the supported
season. It changes shot selection. It does not establish finishing, shot
speed, wrist accuracy or an NHL overall. The ordinary isolated career screen
does not ship or automatically load this private evidence. See
[the input checks](238-linked.md). Keep source files, positive match records,
derived tables, saves and recordings private.

A legacy prior identifies an existing broad player rating and contributes
zero additional delta. An unknown value also contributes zero. Neither is a
measurement. Original generated players use deterministic fictional priors
by identity, position, style and age. The 36 mechanisms below accept those
priors in eligible situations. The lab clamps deviations and applies them
only at the individual input site. A controlled effect does not certify
balance, statistical identification or realistic frequency.

## Match inputs

| Scope  | Keys                                      | Existing decision or movement affected                         |
| ------ | ----------------------------------------- | -------------------------------------------------------------- |
| Skater | wristAccuracy, snapAccuracy, slapAccuracy | Wide threshold for the matching release                        |
| Skater | wristPower, snapPower, slapPower          | Flight duration for the matching release                       |
| Skater | shotVolume                                | Decision to shoot                                              |
| Skater | passing                                   | Pass placement                                                 |
| Skater | puckControl, stickChecking                | Carrier and challenger sides of a stick contest                |
| Skater | faceoffs                                  | Winner threshold only                                          |
| Skater | offensiveAwareness                        | Receiver desirability in the offensive zone                    |
| Skater | gapControl                                | Challenge decision near the edge of reach                      |
| Skater | interception                              | Breaking up a pass                                             |
| Skater | blocking                                  | Shot block attempt                                             |
| Skater | netFront                                  | Tip opportunity for a screening player                         |
| Skater | defensiveAwareness                        | Possession after a disrupted pass                              |
| Skater | speed, acceleration, agility              | Near-cap pace, low-speed acceleration and turning respectively |
| Skater | endurance                                 | Energy expenditure during play                                 |
| Skater | strength                                  | Close-wall puck contest                                        |
| Skater | balance                                   | Recovery after a hit                                           |
| Skater | composure                                 | Accuracy under pressure                                        |
| Goalie | outlet, puckHandling                      | Outlet velocity and retrieval decision                         |
| Goalie | glove, blocker, lowCoverage               | Post-save hold or rebound behavior by modeled height and side  |
| Goalie | reboundControl                            | Rebound after a save                                           |
| Goalie | positioning                               | Crease depth target                                            |
| Goalie | tracking                                  | Movement response to an incoming unblocked shot                |
| Goalie | lateralSpeed, recovery                    | Lateral movement and time-limited movement after a rebound     |
| Goalie | endurance                                 | Lateral movement as time on ice accumulates                    |
| Goalie | composure                                 | Cover decision under late pressure in a close game             |

These are 25 skater and 11 goalie mechanisms. Goalie handedness and height
are provisional conventions. Post-save behavior cannot explain whether a
shot was saved. Legacy goalie handling placeholders and unobserved personality
remain unknown. Testing does not justify activating all deviations.

## Six non-match uses

| Key                        | Input and use                                                  | New development or leadership effect |
| -------------------------- | -------------------------------------------------------------- | ------------------------------------ |
| skater.primaryDistribution | Verified primary assists per 60 from supplied match reports    | None, outcome benchmark              |
| goalie.stopping            | Attributed shots and goals allowed, save fraction              | None, outcome benchmark              |
| skater.learning            | Existing mentoring and position practice guide a review prompt | None, reads the current plan         |
| goalie.learning            | Existing mentoring status informs a review                     | None, no skater repetitions          |
| skater.leadership          | Current letter or active mentor role informs a review          | None, no captain or morale bonus     |
| goalie.leadership          | Active mentoring informs a review                              | None, no captain letter              |

The benchmarks require actual reports and time on ice. The career panel
does not fetch an archive collection for them. Empty samples stay unavailable.
The four advisory uses select at most one review prompt. Existing development
and leadership systems continue independently.

## Viewer and activation gates

- Review roster, player, lineup preview, pro scouting and trade detail in
  the isolated app. Compare same-position teammates by role. Role fit and the
  four pillar ranges do not grant bonuses. Partial club ranges show coverage.
  Keep unavailable Intangibles unknown. Opponent skills require authorized
  scout observations. A league-relative estimate and a projected NHL range
  require appropriate evidence and must not expose the private vector.
- Run `node scripts/sprintGate238.mjs --fingerprints-only`, the focused tests
  and the existing market privacy test against the isolated app. Exercise
  native game advance, archive restart and replay via Electron with
  `scripts/careerScreen238.cjs`. The script creates a disposable profile.
- Run `node scripts/linkedCamp238.mjs --generated --approve-march-rd` for the
  seeded 32-club regression. The flag permits only the named March 4 synthetic
  right defenseman assignment with validated roster, payroll, agreement and
  waiver invariants. Omitting it preserves the normal GM stop. No waiver,
  spending or trade authority is granted. The season is headless live-engine
  play with weekly advance, auto-draft and a predeclared end-of-summer policy.
- Before activation require independent calibration and balance across
  seasons, confirmed evidence permissions and missing-data behavior, compatible
  long-lived archive routing, privacy checks on every exposed estimate, and
  an explicit decision on any development effects. Keep the release on hold.
