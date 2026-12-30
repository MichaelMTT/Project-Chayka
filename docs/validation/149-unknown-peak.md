# Pro scouting evidence and closure checks

Local correction on 53441948f8d989925caab98153ddb959f4c21e28. It supersedes the peak eligibility rule in [the original review](149-pro-scouting.md). The [portrait checks](149-pro-portraits.md) and [draft comparisons](150-active-priority.md) describe earlier runs.

## What a review can establish

The pro report used to calculate and display a peak even at zero games. Only the cost was withheld. A saved opinion needs at least ten reviewed games and at least moderate J26 confidence on its original date to support a peak. The sample comes from saved coverage. Neither later appearances nor a new scout can qualify an old opinion. A valid historical range can widen with age. Low confidence today or 90 days since review withholds cost. Refresh still needs 45 days and new games.

An unsupported review skips projection. It stores the public current overall in the required numeric slot and zero learning. Existing unsupported tuples remain intact on disk and display Unknown. A missing report still says No report. The test injects a legacy peak of 99, reopens the career, adds appearances, and checks that the number stays hidden. The credible path uses the same rounded card projection. This change is confined to the pro desk.

## #149 decision and visibility audit

- Pro target order uses public cap hit, name and ID. Comparables use cost distance and visible criteria. Trade builder order uses overall, age or hit. Neither ordering uses a hidden peak. Roster JSON omits potential. Complete career saves and explicit roster imports retain it.
- The dated opinion affects which alternatives a user can evaluate, whether the desk quotes an acquisition band and whether it recommends waiting, looking for longer control or exploring a deal. The user decides whether to add a player to a proposal. Equal published projections on otherwise identical players give the same advice even when internal valuations differ.
- In market.mts, playerValue still uses internal future value and can protect young players by true potential. Incoming packages, the search for acceptable additions and the CPU verdict use internal valuations. The trade meter uses the verdict ratio. An observer could infer preference from a response or a suggested addition. Neither the desk nor the meter displays the raw potential. A CPU model limited to its own dated pro reports remains separate work. Do not claim that CPU trading has that restriction.

## Paired checks

Eight generated leagues, seeds 149–156, eight clubs and 82 games configured. No season simulation. The probe collected 50 incoming proposals from 329 attempts and reversed them to the user side. These had already passed CPU screening. Of 56 additional roster swaps across opposing overall quantiles, 16 passed, 25 failed on value and 15 had rule problems. This sample cannot estimate a general acceptance rate.

For each of 102 distinct targets, vary only the saved opinion for decision comparisons. Use synthetic NHL appearances with 15 minutes and 75 penalty-kill seconds per game. Keep contracts, clubs and staff at decision time unchanged.

| Scout rating and sample   | Peaks | Cost bands |
| ------------------------- | ----: | ---------: |
| 95, zero games            |     0 |          0 |
| 95, nine games            |     0 |          0 |
| 40, 28 games              |     0 |          0 |
| Original staff, 28 games  |    68 |         68 |
| 95, 28 games              |   102 |        102 |
| Same review after 90 days |   102 |          0 |

All 636 comparisons retained the exact original verdict, cap hit and CPU value. League state and RNG stayed unchanged. Against the pre-fix build all quoted costs and supported reports matched. At 90 days 99 ranges widened. Changing control from one to two years changed 33 bands. Adding $1M to salary alone left every advisory band unchanged and reduced every tested owner valuation. The 28 Regular targets spanned 3.24–19.60 internal units. The advice is a rough asset category, never a salary-adjusted quote or acceptance guarantee.

## Reproduction and issue gates

Run the Node tests for proScouting, scoutingExport, projections, rosterClauses, draftNeeds, mocks, scoutingNumbers and scoutingWorth. All 40 passed along with TypeScript, Vite and formatting. The zero-game hidden read, legacy saved peak and insufficient sample failed before the fix. After building, run Electron with tests/electron/proScouting.cjs. Generated usage fixtures passed the Trades entry path, filters, Enter, reopen, portrait consistency and Add to trade across the run. No panel overflow at six sizes from 1024×768 through 5120×1440. At 1024 and 1440 the selected player had 20 games today and zero reviewed 38 days earlier. Both views showed Unknown with no cost. This run used generated portraits only.

For #149 the original report age, confidence and hidden-value audit can close after the combined gate if the scope is user decision support and an audit. Keep the CPU information boundary above explicit. For #150 the paired 20-pool test covered team-specific rankings, uncertain mocks, traded picks and manual control. Need changed 42 of 1,655 CPU choices and cost at most 0.987 private grade points. All 621 clear leads over 1.5 held. Changing user scouting changed the old media board in eight pools and the new one in zero. Across 256 opening-round slots the media identified 155 first-round players and 17 exact slots, stronger staff 191 and 23. Close #150 only after the owner and priority changes pass the combined gate. Long-term graduation, star retention and payroll belong to #164 and #1.
