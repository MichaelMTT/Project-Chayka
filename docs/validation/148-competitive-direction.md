# M38 competitive direction | #148

Base 2185197b2d85213ab93c311098377d87b758c6fe. Scoped to CPU trade decisions with NHL rules and club identity enabled. No save fields or random draws added. Existing season-end standings still set direction at camp. The existing GM youth preference, requests, shopping exceptions and user authority remain in effect.

## Paired evidence

Seed 26 with the responding club held fixed. Each row changes only its plan. The deadline offers pass legality and give identical payroll comparisons across plans. The paired tests also check reload and unchanged source state.

| Fixture                              | Rental for a 2027 pick | Contending | Building | Rebuilding | Additional player protected in rebuild |
| ------------------------------------ | ---------------------- | ---------- | -------- | ---------- | -------------------------------------- |
| Generated, 8 clubs, 28 games         | p16 for round 2        | Accept     | Accept   | Decline    | p52, age 25, three years               |
| Supplied opening contracts, 32 clubs | p8 for round 3         | Accept     | Accept   | Decline    | p46, age 24, five years                |

Before this change both young players were available under all three plans. Rebuilders now keep active players through age 25 at the existing good quality threshold with more than one year of control. Direct negotiations remain possible at the existing core premium. A broader regular threshold disrupted the #197 offer fixture and was narrowed.

The original rental discount alone still let the generated rebuilder pay a third for p16. That deal now flips from acceptance 22 days out to rejection 21 days out. A restricted player or signed extension is exempt from the rental adjustment. Rebuilders ask for another quarter of rental value, other clubs 12% only without a net lineup gain. Each rental adjustment is capped at four trade value points.

In the generated extension fixture the contender has $10.4M available next season after reserving minimum salaries. The incoming $16M extension leaves a $5.6M shortfall and changes the answer while current cap legality stays identical. Only new shortfall costs extra, one value point per percent of cap, capped at four. These are design weights. The estimate uses fixed assignments and today's cap until the existing forecast arrives. It includes signed extensions, retention and buyouts. It does not predict re-signings, raises, future recalls or spending by owners.

A synthetic final free-agency day exercises actual camp rollover in both directions. It does not establish multi-season balance.

## Checks and limits

TypeScript and changed-file formatting passed. All 77 tests passed across m38, friends, clubs, m11, m32, testerMarket, rumors, payrollPlanner, openingPayroll, deals, m33Extensions, rosterRules and rivals. Integration still needs the combined gate.

Broader M38 work remains open for separate owner and coach preferences, turnover, rejection memory and budget parity pending #171. Reuse the existing scouting visibility rules for M39. No private potential or internal trade prices are added to replies.

## Follow-up on 012f1cba8d3eb0d9cd4ec50f531e4e6926a4e559

Previously only camp refreshed the CPU plan, leaving trades and signings in the draft and free agency on last year's plan. The new review runs after the final before any offseason moves, then recomputes from the same completed standings at camp for saves already in summer. A pre-change mid-summer save retains its stored plan until camp. The user's mandate and the legacy camp policy when club identity or NHL rules are off remain untouched.

- A finalist contends. Otherwise compare the club's points per game to the league median. Require at least 0.10 points per game and at least four points over its schedule in separation, plus a top 30% or bottom 25% finish. Use the middle rank of tied teams. These are design choices, without a claim of predictive accuracy.
- A middle finish or consecutive finishes at opposite extremes means Building (retooling). A new finalist takes precedence. An absent or unusable record leaves the plan intact. No in-season streak checks or hidden player forecasts. The pure directionReview helper explains the latest completed season. It does not track historical owner or GM changes.
- The existing trade desk consumes judge(l, deal).text in Trades.tsx. The verdict shape and prices for a fixed plan are unchanged from 012f1cb. Surface the text and legality problems to scouting clients. Keep underlying ratings, potential, numerical valuations and internal price components private.
- The short bracket uses the quick engine through the actual final. Both CPU finalists changed direction before the draft. A save round-trip and a date jump to June 30 exercise July 1 market opening, with a separate camp fixture. The tests include tied and opposite finishes, single-game stability, public explanations, signed salary and reload. These are focused scenarios, without long-run calibration.

### Rejected trades need a separate decision record

Club.trades holds sentiment from completed transactions. League.pastTrades tracks completed user deals and pastOffers records player contract negotiations. The league office belongs to the controlled club. Neither decline handler (Answer.tsx and Trades.tsx) keeps the declined deal. Disappearance could also mean expiry, a roster move or inbox eviction. An interactive judge preview is never a rejection.

This slice suppresses an identical CPU proposal while the original is pending, preserving a changed pick, condition or retained share. For explicit declines, propose one optional league list of the last 16 date-stamped proposal keys, default empty. Include controlled club, counterparty, assets on each side, salary shares, assignments and pick conditions in a normalized key. Both decline handlers should call one action that checks the live proposal ID and records it once. Suppress the identical proposal for 14 calendar days, independent of expiry. Validate shape, dates and bounds on load. Test both handlers, double click, old saves, reload, changed terms, other clubs, day 13 versus 14, accepted and expired offers, and zero extra random draws. No decline history or schema change is included here. CPU ownership, staff turnover and budget parity remain separate decisions.

TypeScript, formatting and all 126 tests across the earlier 13 files plus seriesOutcome, office, salaryCap, briefing and draftAssets passed. Combined integration checks remain pending.
