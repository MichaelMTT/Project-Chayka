# #238 · Staff advice integration contract

This is a read-only candidate on owner integration 733a62c. StaffPage.tsx also changed in integration/155-237 and codex/177-controller. Wire these calls after those edits are reconciled. Keep the waiver, coach identity, offer and keyboard controls owned by their existing controllers.

## Card and negotiation interface

1. Import staffBadge, badgeOffer and badgeReview from ../franchise/staffBadges.mts. On StaffPage.tsx, show staffBadge(l, s) beside the specialty on employed and available cards. Null means no badge. In Talks, recompute badgeOffer(l, s, terms) whenever the proposed post, salary or term changes. The role parameter is important for a head coach considering an assistant post. Exclude the user coach via isYou on the creator branch.
2. Render name and benefit as text. For shift draw three staggered short horizontal strokes inside a rink outline. For rest draw two calendar squares with an open interval. Use original inline strokes, currentColor and aria-hidden. Keep names visible at 1024, 1440 and wide sizes without a tooltip. No focusable decoration. Retain return focus after closing negotiations.
3. For available candidates call badgeOffer(l, s) for asking terms. Display salary, years and remaining authority after the proposed offer. If blocked is set, show its exact reason and keep the normal offer gate. No discount or automatic removal of incumbents. A person in an unfilled role supplies no service until hired. Contracts and negotiations continue through the existing market. The service is a hiring differentiator at existing wages.
4. Call badgeReview(l, s.id) only on employed cards. No review means no qualifying case right now. A return value is a comparison that may be read again without side effects. Do not publish it as an inbox event, award, player stat or automatic action. No listener, counter or saved field is required. Recompute on every change of staff, role, lineup, time or availability.

## What to show

- **Shift Review** uses the last completed ten-game main-club review with the same plan target. Show player, date, observed minutes per appearance, games played, goal, unit, current and proposed share, projected minutes before and after, total affected skaters and largest projected reduction. Distinguish projection from observed time. The service examines one to four percentage points using the existing share limits and projections. It skips changes that reduce an active plan, minute promise or explicit even-strength instruction. It never substitutes a player. Any manager edit must use the ordinary ice-time screen with its existing authority checks.
- **Rest Window** explains the normal rotation for the second game of a back-to-back. Show the previous and rested goalie, start counts for this club over 14 days, strain, existing selection reason and a reminder if a start promise is active. Use starts as recorded in the game ledger. Do not assert that the other goalie had zero relief minutes. A manual choice, missing history or unavailable pairing suppresses the explanation. Start selection remains unchanged.
- Only one qualified person in the relevant post can provide the comparison. A stable one-in-six design chance is keyed to seed and person. It is a balance hypothesis, independent of the existing ±8 specialty and rating. Older careers derive it without changing stored terms or consuming randomness. The user can see an empty specialist market.

## Checks before activating

Use the actual Staff page in a generated and a supplied career. Test vacancy, unaffordable offer, role switch, extension, hire, dismissal, changed terms, keyboard return, old-save reload, waiver risk, manual starts and the secondary league. Confirm no advice leaks into a locked action. Compare paired seasons with the same RNG and manager choices. Measure reviews eligible, decisions accepted, minute shortfall over the next ten games and avoided repeated starts. Account for teammates’ plans and incremental wages. Require no extra breaches or unauthorized actions. No improvement is measured yet.

## Separate ratings evidence

No active rating conversion is proposed. Before using a modern provider in any public product, obtain rights for data access, storage, modeling and redistribution of derived ratings. Require dates, stable IDs, minutes by strength, team stints, role, shot quality, goalie presence and independent held-out seasons. Passing, defensive denials, puck retention and rebound control require their own observed opportunities. League translation requires comparable movers and non-graduates. Cross-check current game attributes without treating another game’s overall or salary as a target.
