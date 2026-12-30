# #238 · Staff advice integration contract

The Staff page shows an eligible specialist's service on their staff card or candidate row. Select the service button for the benefit, annual cost, remaining authority and any hiring constraint. Negotiations update the quote with the proposed role, term and salary. Legacy user coaches receive no badge. The comparison is read-only, recalculated from existing records and never used to make a lineup change, waive a player or approve an offer.

Run node --test tests/js/staffBadges.test.cjs to reproduce the service, scarcity, vacancy, offer and save checks, including server rendering of both services in StaffPage. The original UI is adapted from fae5f32 to preserve the GM-only flow on #254.

## What to show

- **Shift Review** uses the last completed ten-game main-club review with the same plan target. Show player, date, observed minutes per appearance, games played, goal, unit, current and proposed share, projected minutes before and after, total affected skaters and largest projected reduction. Distinguish projection from observed time. The service examines one to four percentage points using the existing share limits and projections. It skips changes that reduce an active plan, minute promise or explicit even-strength instruction. It never substitutes a player. Any manager edit must use the ordinary ice-time screen with its existing authority checks.
- **Rest Window** explains the normal rotation for the second game of a back-to-back. Show the previous and rested goalie, start counts for this club over 14 days, strain, existing selection reason and a reminder if a start promise is active. Use starts as recorded in the game ledger. Do not assert that the other goalie had zero relief minutes. A manual choice, missing history or unavailable pairing suppresses the explanation. Start selection remains unchanged.
- Only one qualified person in the relevant post can provide the comparison. A stable one-in-six design chance is keyed to seed and person. It is a balance hypothesis, independent of the existing ±8 specialty and rating. Older careers derive it without changing stored terms or consuming randomness. The user can see an empty specialist market.

## Checks before activating

Use the actual Staff page in a generated and a supplied career. Test vacancy, unaffordable offer, role switch, extension, hire, dismissal, changed terms, keyboard return, old-save reload, waiver risk, manual starts and the secondary league. Confirm no advice leaks into a locked action. Compare paired seasons with the same RNG and manager choices. Measure reviews eligible, decisions accepted, minute shortfall over the next ten games and avoided repeated starts. Account for teammates’ plans and incremental wages. Require no extra breaches or unauthorized actions. No improvement is measured yet.

## Separate ratings evidence

No active rating conversion is proposed. Before using a modern provider in any public product, obtain rights for data access, storage, modeling and redistribution of derived ratings. Require dates, stable IDs, minutes by strength, team stints, role, shot quality, goalie presence and independent held-out seasons. Passing, defensive denials, puck retention and rebound control require their own observed opportunities. League translation requires comparable movers and non-graduates. Cross-check current game attributes without treating another game’s overall or salary as a target.

## Native verification on #255

After `npm run build:game`, run `npx --no-install electron tests/electron/staffAdvisories.cjs`. The disposable fixture selects generated staff IDs to exercise both services and one applicant. It seeds a completed plan and recent goalie records. It measures neither prevalence nor season-long value.

At 1024 × 768 and 1440 × 900 the two reviews fit the staff column. Enter opened the candidate breakdown, Escape restored focus to its button and Talk displayed the proposed service. In the fixture the candidate cost $975,000 per season for two years, $450,000 beyond current authority. The occupied post also blocked hiring. The current salary stays in the calculation until the incumbent actually leaves. Review text expands its own row only. Missing prior goalie evidence withheld the review. No career contract or schedule was written outside temporary storage.
