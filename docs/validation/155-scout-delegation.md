# #155 Scout second opinions

A GM can authorize one named club scout to spend one existing daily visit on the highest-listed draft prospect with exactly one saved report from another scout. The other visits still follow the ordinary rotation. Scouting already done stays in the career when the GM declines or revokes permission. Explicit scout assignments, including Everywhere, override and clear the permission. If the scout leaves the club, the GM must authorize another scout. The older draft-report model keeps its original behavior until the next class.

## Presentation handoff

In Scouting, call `setScoutSecondOpinions(league, scoutId)` when the GM chooses to authorize a current scout. Call `setScoutSecondOpinions(league, null)` for decline or revoke. Offer `assignScout(league, scoutId, null)` to clear an explicit assignment before offering authorization. `scoutSecondOpinions(league)` returns the authorized scout ID, the next eligible shortlist target, a status explanation, and the completed visits within the last seven calendar days. Render that activity in one optional summary with the dates, scout and prospect names. The next target can change as other scouts work. Each completed visit represents a new saved independent report. If a person has since left the career, use a short fallback label. No action needs a modal or inbox alert.

## Validation

The paired seed-26 test checks that the actual calendar visit produces a second saved report. It covers the old and new save paths, repeated same-day calls after reopen, declining or revoking future work, explicit assignments, scout departure, wrong-club and wrong-role authority, rolling activity, and RNG draw preservation when the priority changes a visit. The candidate supplies the gameplay API and leaves presentation to the Scouting UI integration. Other M40 authority remains outside this slice.
