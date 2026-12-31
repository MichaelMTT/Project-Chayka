# Position familiarity and the match boundary (#204)

## Live 0.35 update

The original profile-only assessment below is historical. Lines and live five-on-five assignments now use the same role-specific ratings. The game assumptions are 1% for the opposite side, 2% between centre and wing, and 8% across the forward–defence boundary. Familiarity in the selected role recovers a third at 10 qualifying games and two thirds at 30. Qualification or a natural slot removes the adjustment. Raw ratings never change. The coach retains a separate preference for reliable cover. Temporary rotations and faceoff duties do not change the assignment.

On the disposable Electron fixture, dragging a 92 LW with 32 qualifying games to centre showed 90 and a 0.7% reduction in puck handling, passing, defence and faceoffs. Reopening preserved the change and returning to LW restored 92. The six-size profile test checks that the bottom is reachable on scrolling laptop layouts. Run tests/electron/familiarity.cjs with Electron, once with --drag and once without.

The 779e7f5 engine recorded five local comparison games with scripts/engine-fixtures.mjs. The frozen 0.34 registry replay matched states, frames, reports and events for all five, including a coached game with nine commands. A generated live-engine calendar (seed 47, 32 clubs, 82 games, six workers, preseason enabled in a disposable careerlab adapter) ran from camp to next camp across 2,700 games. This single headless run checks continuity only.

## Original profile-only assessment

Implementation base 34593ba2f8581fb23aa390f30309a9cbdb2ce874. Review against the tester request in #204, the J25 plan criteria and docs/ENGINE_API.md. Keep #204 open for graduated match effects.

## Decisions the player can make

Open Lines & Systems and focus a pinned learner. Open Full profile, then Change plan. Choose a second position and keep that player in its even-strength slot. The card, profile, plan and development list use one description. The profile compares the current lineup grade with the qualified grade at today's ratings. A generated 92 LW with 74 faceoffs in the native fixture has C slot grade 87 now and 90 when qualified. His primary grade remains 92. The estimate describes lineup fit only. It cannot predict how many draws he will take or win.

| Qualifying games in the selected slot | Label      | Current selection rule                |
| ------------------------------------- | ---------- | ------------------------------------- |
| 0–9                                   | Unfamiliar | Unlisted                              |
| 10–29                                 | Learning   | Unlisted                              |
| 30–39                                 | Practised  | Unlisted                              |
| 40                                    | Alternate  | Listed alongside the natural position |

The two new descriptive breakpoints correspond to one and three ten-game review intervals in length. Individual review dates can diverge from qualification dates. Natural always means the original primary. Imported alternates and completed alternates share the same label. There is no inference of games, training history or skill from a missing plan. A plan can start through age 24 on the user's main or minor roster. An existing alternate prevents a second project. Goalies cannot train. A forward may try another forward slot and a defender can switch sides. Changing the selected slot or ending the plan loses the partial count. Eligible continuing plans keep it through camp. The owning club alone sees its training data. Draft prospects expose no hidden ratings.

The existing plans.mts watchPlans rule requires the main club's regular season, positive total ice time and assignment to the target slot for at least half of recorded game time. Changes in recorded lines affect the denominator. Affiliate games, a special-teams assignment alone, playoffs, scratches and absence do not earn credit. An in-game injury can still leave a qualifying game. Training credit is awarded before evaluating the separate development review. The evidence is assignment plus total ice time. A token shift can qualify, so this is not verified minutes at the slot. No new save field, plan credit, coach bonus, attribute, lock, position filter or random draw was introduced.

## Why the match change is separate

- In franchise/lines.mts, fit deducts 1 point for the opposite wing or defence side, 3 for centre versus wing and 14 across forward and defence. A listed alternate uses the slot's own attribute weights. Centre selection separately costs 30% of the faceoff deficit below fit and one point for a non-primary centre. Training never adds faceoff skill.
- In live 0.29.0, engine/systems.mts applies a factor of 0.98 to a winger at centre and 0.92 across forward and defence. The other ordinary cases have factor 1. The match sheet does not carry the alternate or partial training. A qualified winger can therefore still face a centre penalty. Special teams and overtime use different assignment paths. The entry in engine/live.mts that chooses a draw taker adds 100 for primary centres, 12 for the centre slot and subtracts 60 for a defender. That is a selection preference, separate from win probability and draw abilities.
- tests/js/familiarity.test.cjs contains a proposed curve confined to tests. For a permitted project recover zero, one third, two thirds and finally all of the existing positional deduction in the four tiers. The formula is current unlisted grade plus the recovered share of the difference to the fully listed slot grade. Use the same interpolation on a permitted live penalty only if separately calibrated. Never stack a planner deduction into match ratings, grant a higher-than-qualified grade, or relieve a cross-family penalty. This proposal is uncalibrated.

## Next gate for replay and calibration owners

Freeze and register the active engine before any behavioral change. For the next available version after 0.29, agree on a compatible, immutable per-game role snapshot with the replay owner. An absent field must preserve the old setup and archived playback. Do not consult the current career when decoding a historical match. Pass a legal alternate or one active training slot and its bounded tier. Do not write temporary training into the listed position. Gate planner selection and live effects together or document their separate rollout.

Collect actual even-strength seconds in the intended slot while active, excluding departing skaters, special teams and time on the bench. Compare 3, 5 and 8 minutes of exposure per main-club game against today's rule on matched seeds before choosing a floor. Require an active development assignment, one maximum credit per game and no bonus from locks, repeated plan edits or a coaching change. Retain old earned counts as credited games, never impute historic minutes. If this needs new recording data, obtain a contract decision first.

Use identical opposing lineups and swapped home/away seeds for a natural centre, winger learning centre, trained alternate, reversed winger, reversed defender and cross-family emergency substitution. Include a strong-draw winger opposite a weak-draw centre. Test 0, 2 and 4 points of slot preference independently of intrinsic draw skill. Include PP, PK, 3v3, goalie pull, fatigue, injury and exit/return fixtures. Require unchanged old hashes, no new rating or ability writes, no duplicated skaters, monotone bounded fit and no effect in unrelated roles. Measure draw taker share, draw wins, clean plays and team shot/goal changes with paired uncertainty before selecting live parameters.

## Verification

Run Node tests for familiarity, plans, positions, centreCover, lineLocks, lineupPresets and faceoffPlays. All 40 passed. The new locked LW-to-C fixture compares game counts 0 and 39, actual Best Lines, repair, setup and all four preset lineups. Injury cover survives storage without taking over the pin. Recovery and a qualifying game at centre yield one notification, unchanged ratings and RNG, the same lock and the alternate after reload. Existing tests cover mid-game changes, injured participation, changes of assignment, suspension, damaged saves and legacy lock absence.

After npm run build:game run Electron with tests/electron/familiarity.cjs. A disposable generated career opens Lines & Systems with a seeded 32-game history, focuses the pinned skater, opens the profile, saves the continuing plan and reopens it. TypeScript, Vite and hidden native checks passed on the base candidate and on an isolated overlay of the same six source/test files on 6c356eb2881e64c49920f95a87b9c9b44d8979b7 with queued portraits. The profile had no measured page overflow at 1024×768, 1280×720, 1440×900, 1920×1080, 2560×1080 and 5120×1440. Native evidence is a generated fixture, not a 40-game simulation. Supplied art, the complete test suite, frozen replay comparisons and the eventual combined integration gate were not run here.
