# Contracts, clauses and the cap

Code: `franchise/market.mts`, `negotiate.mts`, `clauses.mts`, `restricted.mts`. Tests: `tests/js/rosterRules.test.cjs`. The sizes are design choices, not measurements.

## Payroll

`payroll(l, clubId)` is the only calculation. It adds the roster, the part of affiliate salaries above $1.15M, buyouts, salary kept in trades and signed offer sheets, and takes off relief for long injuries. A player on injured reserve or on waivers holds no roster spot.

## Talks

1. `asks` sets the price from rating, age and circumstances. [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md) lists them.
2. `offerWorth` compares an offer with it. Fewer or more years than wanted lower the offer's worth. A clause raises it: no-movement 5%, no-trade 3.5%, modified 2%.
3. `stance` holds what the player says and the least they would take, which depends on the person, and how many rounds they will sit through.
4. `answer` decides each round. A better offer moves the price toward yours. The same offer again moves nothing. An offer more than 18% under the least is an insult: it raises the price, and repeated ones end talks for 14 days and cost morale.

An offer below the last counteroffer is always answered. The counteroffer comes in up to two forms: on the player's favourite term, and on the one you offered.

An extension is stored in `contract.next` and starts on July 1 when the running deal ends, so it never changes this season's cap.

## Clauses

| Kind | Trade | Affiliate |
| --- | --- | --- |
| Modified no-trade | Blocked to the listed clubs | Allowed |
| No-trade | Blocked | Allowed |
| No-movement | Blocked | Blocked |

- A clause signed before age 27 starts at 27 (`from`).
- The list comes from the player's own preferences and is renewed each summer.
- `size` without `clubs` means the source did not say which clubs. It is treated as blocking until the player agrees.
- **Asking to waive** looks at how good the club is, the role, home, morale and the person. The answer holds 14 days, for that club only. A refusal costs 3 morale and can be asked again after 30 days. The contract does not change.
- **Commissioner tools** (Settings) change the contract itself.

## Trades

`judge` builds the league as it would be after the trade, with your roster moves and the other club's, and checks that. Problems on your side come with fixes you can add to the proposal. A club over the cap may make a trade that lowers its payroll. Limits on kept salary are in `retainLimit`.
