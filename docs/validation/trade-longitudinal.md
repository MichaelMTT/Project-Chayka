# CPU trade market over two seasons

Run `node scripts/tradeLongitudinal.mjs 26,198 2 16 42` with Node 24.4.0.
To reproduce the control, copy just this script into a clean worktree at
`4e202bda08a721ef6895b98962fcacd19d1365d1`. All inputs are generated.
Each seed starts a separate career with 16 clubs including one inactive human
GM, eight playoff places and 42 regular-season games per club. Each career
continues through two season changes with the assistant handling the user
draft and roster blockers. NHL rules, affiliate games, injuries, contracts and
the normal calendar are enabled. The existing quick engine supplies scores and
player statistics. This measures market behaviour under those outcomes.

The script uses a process-local Node module hook to observe the actual swap
before and after it executes. It checks player and pick ownership, asks the
regular trade judge for the offer and cap verdict, and compares all transaction
rows before and after JSON reload through checkLeague. It also checks the
number of trade receipts against executed swaps and the identity links against
the participants stored at the time. No saved career or external data is read.

## Results

| Four league seasons per version | Control | Corrected |
| --- | ---: | ---: |
| CPU trades by seed and year (26 then 198) | 66, 58, 57, 57 | 67, 47, 56, 55 |
| CPU trades total | 238 | 225 |
| Trades with picks | 144 | 130 |
| Pick transfers by round, 1 through 7 | 60, 37, 24, 14, 8, 8, 24 | 53, 26, 27, 15, 11, 6, 16 |
| Future picks beyond the next available draft | 126 / 175 | 124 / 154 |
| Repeated transfers of a previously traded selection | 14 | 15 |
| Regular season before the final 21 days | 59 | 54 |
| Last 21 days through March 6 | 25 | 21 |
| March 6 alone / after deadline through playoffs | 0 / 0 | 0 / 0 |
| Draft phase / free agency / training camp | 67 / 80 / 7 | 67 / 72 / 11 |
| Expiring players in final 21 days, including restricted players | 31 | 27 |
| Players moved / 88+ overall / protected 88+ moved | 527 / 12 / 0 | 505 / 7 / 0 |
| CPU stars protected at season snapshots | 185 / 217 | 183 / 216 |
| Club sides receiving a player at a thin position | 209 / 476 | 189 / 450 |
| Sides below a primary-position target after the deal | 101 | 81 |
| Sides with less than one minimum salary of space who gained room | 15 | 17 |
| Highest projected contract count | 50 | 49 |
| Trade rule violations | 0 | 0 |
| Trades below the recipient's asking price | 2 | 0 |
| Summer first-round quotes inconsistent with a fresh season | 128 / 128 | 0 / 128 |
| Transaction rows at second rollover, summed across saves | 2,098 | 2,070 |
| Rows in the older archive, included above | 898 | 870 |
| Changed or missing rows after reload | 0 | 0 |

A thin position has at most its required number of available primary players
(4 centres, 8 wings, 6 defenders, 2 goalies). Position cover and subsequent
recalls can still fill a lineup. On the corrected run, rebuilding clubs
acquired 61 picks and 32 under-25 players in 93 club sides, compared with
18 and 9 in 113 contending sides and 75 and 32 in 244 building sides.
All 60 CPU club opening-day snapshots met the floor.

## Regressions and controls

- On July 1 and September 19, quote next year's firsts and compare each with
  the identical roster and date under a fresh season counter, empty results and
  no playoff qualifiers. Before the change, last season's standings, completed
  bracket and extra year of discount affected every comparison. The largest
  difference was 13.66 units (first overall is 45). Use the contract year for
  forecast, lottery eligibility and uncertainty from July. Keep the old season
  available to the history screen. The corrected deadline first-round range
  across the four seasons was 6.00 to 28.13. The known draft order yielded
  6 to 45 in all four. No change to the market curve or draw weights.
- On September 20 in both seed 26 seasons the salary-floor route accepted
  trades 1.50 and 1.15 units below the recipient's ask. It checked legality
  alone. Require the normal affirmative verdict. A synthetic six-year
  $11M dump with a third is refused while a compensated one-year $4M upgrade
  still reduces the floor deficit by $3M. See `tests/js/marketRollover.test.cjs`.
- The offscreen Electron test `tests/electron/marketHistory.cjs` uses Continue
  and Trades, selects a 2028 second for a 2028 first in a synthetic July save,
  and compares the rendered response and interest with the fresh-season
  verdict. The measured offer covered 24.7224% of the ask. It also verifies
  sorting above 100, search and two identically named players' profile links.
- Run `node scripts/pick198.mjs --verify` for the 32-team valuation control.
  Both human and CPU proposers still fail to obtain known first for third.
- To isolate the deadline, create fresh 16-club, 42-game, eight-playoff-club
  leagues with seeds 1 through 12. Set regular season, assign every game before
  March 6 a regulation 3-1 win for the lexically smaller club ID, and call
  clubsTrade once on separate clones dated March 6 and March 7. There were
  33 deals on the deadline and none the following day. Fresh rosters lack
  the prior depletion and injuries of an evolved market.

The small cohort does not establish NHL trade frequency, deadline-day balance
or a target share of firsts. Firsts and distant picks changed hands frequently.
After a different summer decision, later rosters, offers and random draws can
diverge. Do not interpret the volume change as an isolated causal effect.
The paired quotes and controlled salary dumps isolate the two specific defects.
