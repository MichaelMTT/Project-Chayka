# Closing the NHL trade market

## Completed NHL trades

Count registered transactions once. The league's deadline release controls the
day count when the web tracker's posting date differs. The lead-up figures
below have deliberately different observation windows and are not summed or
used as quotas. All three deadlines were at 3 p.m. Eastern.

| Season | Lead-up evidence | Deadline date | Completed deals | Players |
| --- | --- | --- | ---: | ---: |
| 2023-24 | [21 deals in the preceding three days](https://media.nhl.com/site/vasset/public/attachments/2024/03/17803/MorningSkate030824.pdf#page=8) | [March 8](https://media.nhl.com/site/vasset/public/attachments/2024/03/17811/TradeDeadline030824.pdf) | 23 | 33 |
| 2024-25 | [March 4, 5, 6 had 1, 4, 7 tracker entries](https://www.nhl.com/news/2024-25-nhl-trades) | [March 7](https://media.nhl.com/site/vasset/public/attachments/2025/03/18764/trade%20deadline%202025.pdf) | 24 | 47 |
| 2025-26 | [Seven trades March 5 before midnight](https://media.nhl.com/public/news/19588) | [March 6](https://media.nhl.com/public/news/19592) | 20 | 33 |

- [Carolina acquired Guentzel and Smith](https://www.nhl.com/hurricanes/news/canes-acquire-guentzel-smith-from-penguins) before the 2024 deadline, sending players and conditional picks with Pittsburgh keeping 25% of Guentzel's salary. [Colorado's 2025 Nelson deal](https://www.nhl.com/avalanche/news/avalanche-acquire-nelson-dufour-from-new-york) included a first with a fallback and a conditional third. Those are expensive specific acquisitions. A pending UFA need not command a first.
- The [2026 transaction list](https://media.nhl.com/public/news/19592) ranges from a conditional seventh for Deslauriers to multiple conditional high picks and players in the Kadri package. [NHL coverage](https://www.nhl.com/news/nhl-trade-deadline-day-slowed-by-salary-cap-rental-market) identifies cap and rental supply as constraints. [Ottawa](https://www.nhl.com/senators/news/staios-we-feel-very-good-about-our-team) made two moves the day before and none on the day. Rumours, private asks and calls are not completed trades.
- [Draft-weekend deals](https://www.nhl.com/news/live-blog-2025-nhl-draft), including Montreal moving two firsts for Dobson, belong in a different period. The game uses calendar dates and has no intraday cutoff. The NHL day totals include transactions involving farm players and rights. The game searches for NHL roster improvements and excludes the user club from automatic trades.
- [CBA section 16.4](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=123) allows active-roster expansion on deadline day subject to Article 50. The existing game trade judge still prevents worsening a roster over its configured limit. This change does not relax that guard or alter broader roster maintenance.

## Approach

On the original March 5 checkpoint for seed 26, 183 of 320 sampled random
pairings had no eligible target. The original search could run through the
useful rentals early and still miss the clubs that had matching needs. The
first attempt at targeted matching was also too narrow. For seed 26 it
ran into 22 seller-floor refusals in a closing-day diagnostic. In the
initial full-calendar comparison with few non-rental options, 42 of 45
three-day targets were rentals.

For NHL rules with club identity and a live race, the final three dates now
use one standings forecast per trading session. It finishes the remaining
schedule in 32 deterministic paired samples, using points rates regressed
toward even by ten games, observed overtime frequency and the existing
division and conference qualification rules. Ties use a deterministic
draw. This is a decision heuristic, not a calibrated sportsbook forecast.
It does not consult future scores or consume career RNG.

- Clubs below even odds shop expiring unrestricted players, older veterans with short control, surplus depth and players already being offered or seeking a move. Clubs closer to the cutoff are less willing to sell, especially outside a rebuild. Each candidate's chance of being discussed rises toward the cutoff. There is no minimum number of deals.
- The seller approaches up to three interested teams on the playoff side of the forecast. Rank by lineup help at the position, available personnel, playoff prospects, direction and seeded variation. A marginal depth gain must have modest compensation and cannot weaken the projected healthy lineup. An injury replacement can also help immediately.
- An eligible rental can use salary matching and limited retention to cover the buyer's shortfall or seller's floor. Both directions of the offer go through the regular evaluator. The responding team must accept and the buyer still runs its existing price and lineup checks. A cached forecast supplies the same rental factor used by the ordinary trade desk. Positive rental value interpolates between the existing 70% and 100% endpoints. Restricted players, extensions, neutral prices, pick forecasts, public draft tiers, pick stacking, core premiums and the July rollover are unchanged.
- The seller cannot infer a user's private scout grades. Offer legality still checks clauses, eligibility, retained contracts, cap, floor, reserve list, owned picks and roster projections. Only the existing swap function writes trades to history.

## Reproduction and measured outcomes

Run `node scripts/tradeLongitudinal.mjs 26,198,259 1 32 84` on Node 24.4.0.
For the control, copy the benchmark script alone into an isolated worktree at
`2f511c5392d2b51df41fc90e98050b81951ce97c`. The baseline measurement used
the same observer with two extra generated checkpoint exports and without
the final per-swap payroll equality assertion. No external assets are needed.
Three generated 32-team careers per version played the 2026-27 calendar
through camp, 1,344 scheduled NHL regular-season games each, with affiliate
games, injuries, full transactions, draft and playoffs. The existing quick
engine supplied outcomes. One GM abstained from trading. Forecast samples
are separate from the career seeds.

| Seed | Season deals | March 4 | March 5 | March 6 | March 6 clubs | March 6 players after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 26 | 97 to 126 | 2 to 2 | 1 to 7 | 2 to 17 | 4 to 19 | 36 |
| 198 | 122 to 143 | 0 to 5 | 1 to 5 | 0 to 18 | 0 to 17 | 33 |
| 259 | 113 to 125 | 3 to 5 | 0 to 4 | 1 to 16 | 2 to 18 | 27 |

| Measure across the three careers | Original | Revised |
| --- | ---: | ---: |
| Regular season before the final 21 days | 88 | 88 |
| Last 21 days, including deadline | 46 | 115 |
| Last three dates, including deadline | 10 | 79 |
| Deadline alone | 3 | 51 |
| After deadline through playoffs | 0 | 0 |
| Draft / free agency / camp | 66 / 115 / 17 | 59 / 116 / 16 |
| Total CPU trades | 332 | 394 |
| Last three dates, unrestricted expiring targets | 10 | 50 |
| Last three dates, retained deals | 0 | 9 |
| Last three dates, pick transfers / firsts | 4 / 0 | 74 / 9 |
| Deals with rule violations or below recipient ask | 0 | 0 |
| Protected stars moved | 0 | 0 |
| CPU clubs below floor or over cap at cutoff | 0 / 93 | 0 / 93 |
| CPU clubs above 23 active at cutoff | 3 / 93 | 2 / 93 |
| Highest projected contract count in a swap | 45 | 50 |
| Transaction rows through camp | 3,112 | 3,192 |

- The revised closing windows involved 22, 24 and 23 distinct CPU clubs,
  with a maximum of six, six and four appearances by a single club.
  Rebuilding clubs were buyers three times and sellers 14 times. Contending
  clubs were buyers eight times and sellers 14 times. The recorded season
  plan can differ from the current playoff race. Each deadline deal in the
  output includes date, both club IDs and plans, pick rounds, target overall,
  expiring status, retention, player count and active counts before the move.
- The candidate compared actual payroll use, floor shortfall, active and
  contract counts to the projected values for both sides of all 394 swaps.
  Every receipt matched a trade, player and pick owners changed correctly,
  and the transaction lists survived JSON reload through checkLeague.
  No deals worsened an existing over-limit count. At the cutoff STO had 25
  active in seed 26 and KIN had 24 in seed 259 in both versions. IRO also
  had 24 in seed 259 on the control. Existing calendar handling of roster
  size remains a separate review. No cap or floor exception was granted.
- The five tests in `tests/js/deadlineMarket.test.cjs` cover the race,
  receiving-club valuation, restrictions, no-trade clauses, deterministic
  reload and interactive day advances. The 25-file focused suite passed
  177 tests including human/CPU rejection of known #16 plus #65 for #2,
  accepted positive controls, pick stacking and elite assets.
  `node scripts/pick198.mjs --verify` and `npm run check` passed.
- Separately, from the generated seed 26 control checkpoint on March 5,
  managedAdvance played eight NHL games with live engine 0.33.0 and reached
  March 6 with 21 trades and all 32 clubs inside the cap and floor. All 218
  transaction rows matched on reload and no new trade appeared March 7.
  The human-facing calendar function was exercised directly, without GUI
  automation. The checkpoint still had the control's March 4 and 5 trades.

The three careers average 17 trades and 32 player transfers on deadline day.
The three NHL examples average 22.3 trades and 37.7 players. That residual gap
matters, especially for non-roster deals. The sample is small and generated.
It does not measure real-roster balance, classify every rental as a bargain
or reproduce conditional trade terms from the historical examples. Nine
firsts in 79 closing trades included a 79-overall rental target. Review that
tail with actual class quality, pick horizon, cap and package context before
drawing conclusions. There is no forced trade count or new fixed pick veto.
Changes in subsequent offseason activity can follow from different rosters
and random draws. Full integrated live-season testing remains separate.
