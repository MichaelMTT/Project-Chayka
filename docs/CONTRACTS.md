# Contracts, clauses and the cap

Code: `franchise/market.mts`, `negotiate.mts`, `clauses.mts`, `restricted.mts`, `wants.mts`, `promises.mts`. Tests: `tests/js/rosterRules.test.cjs`, `negotiations.test.cjs`, `promises.test.cjs`. The sizes are design choices, not measurements.

## Payroll

Injury relief is the credit available today. It can change before a player is cleared. Payroll shows the amount only. The medical report supplies the estimated window in player and lineup messages. The simulation still uses the actual injury to enforce the existing cap and roster rules.

`payroll(l, clubId)` is the only calculation. It adds the roster, the part of affiliate salaries above $1.15M, buyouts, salary retained in trades and signed offer sheets, and takes off relief for long injuries. A player on injured reserve or on waivers holds no roster spot.

For careers created with M26, payroll also counts active and affiliate contracts and reserves places for offer sheets and arbitration. The limit is 50. The floor uses payroll before long injury relief. The regular season stops for a user below the floor. See [league rules](LEAGUE_RULES.md) for sources and differences.

### Reserve list

For NHL rules, the [2026–30 CBA, Article 1](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=26) limits the reserve list to 90 players. In the game, `payroll().reserveCount` includes signed players across both levels and unsigned players whose rights the club holds. A signed incoming offer sheet reserves one place pending a match decision. Arbitration uses an existing rights entry. Re-signing a player or signing a club's own draft pick adds no new name.

Check this limit independently of the 50 contracts and active roster size. A direct two-way AHL signing needs an available contract and reserve place even when the NHL roster is full. It also requires waiver exemption and room for the affiliate cap charge. Trades can move a club at the limit toward compliance. This check does not change earlier saves, draft selection or mandatory CPU lineup repair.

## Negotiations

1. `wants.mts` gives each player two or three of money, term, role, winning, home and security, in order. They follow from the player and never change. This is our own design.
2. `asks` sets the price from rating, age, circumstances and what this club offers of those wants. [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md) lists them. No price or arbitration award goes over 20% of the cap (`maxSalary`).
3. `offerWorth` compares an offer with it. Each year more or fewer than wanted lowers the offer's worth by 2.2%, on an entry-level contract by 10%. A clause raises it: no-movement 5%, no-trade 3.5%, modified 2%. For those who want term a wrong number of years costs more, and for those who want security a clause counts for more (`leaning`).
4. `stance` holds the numbers of the person. The least they take is 88 to 100% of the price. How far above it they open, how much they give and how many rounds they sit through depends on the agent: straightforward, hard bargainer, impatient or patient (`styles`). On an entry-level contract they open at 100% and take 98%. `talksWith` also says when an offer would end negotiations (`ends`), and the page shows it before you send it.
5. `answer` decides each round. A better offer moves the price part of the way down to the least they would take. The same offer again moves nothing. An offer more than 18% under the least is an insult: it raises the least by 2%, up to 6% in all, and uses up two rounds. When the rounds run out, negotiations stop for 7 days, or 14 after an insult. That costs something: the least they take rises by 3%, up to 10% with insults, the price goes back to the opening one, and your own player loses 4 morale, or 7 after an insult. After the second time a player of 27 or more waits until July 1.

An offer below the last counteroffer is always answered. The counteroffer comes in up to two forms: on the player's favourite term, and on the one you offered.

### Other clubs

When you have made a free agent an offer in the last 5 days, another club that wants the player bids (`League.bids`) and does not sign them at once. The player decides 2 to 4 days later. A better bid replaces the first one, with the same deadline. To sign the player you must beat the best bid, seen through what the player wants, so it need not be the most money. A club withdraws if it has no room left on the day. An open bid keeps its cap space and roster spot.

An extension is stored in `contract.next` and starts on July 1 when the running deal ends, so it never changes this season's cap.

## Agents

Every player has an agent (`agents.mts`, J28). There are 40 in a career, all invented. Who represents whom follows from the player and the seed and is not saved. An agent has the same style as all the clients, so nobody's way of negotiating changed.

An agent's view of your club runs from -100 to 100 and follows from what you did to any client:

| What                                                    | Points                   |
| ------------------------------------------------------- | ------------------------ |
| Kept a promise                                          | +20                      |
| Signed within three offers, entry-level contracts aside | +8, at most +24 together |
| An insulting offer                                      | -10                      |
| Negotiations that failed                                | -15                      |
| Broke a promise                                         | -40                      |

Talks with one player within 60 days leave one mark, the worst. Everything fades over two years. From 8 the view is good and from 40 very good, and the same below zero. `League.agents` keeps the events, nothing else. The sizes are our own design.

The view counts when you negotiate (`swayOn`, used by `talksWith` and `offerContract`):

| View      | Price | Offers the agent hears  |
| --------- | ----- | ----------------------- |
| Very good | -3%   | one more                |
| Good      | -2%   | one more                |
| Poor      | +2%   | one fewer, at least two |
| Very poor | +3%   | one fewer, at least two |

The page names the reason that weighs most, with its date. Nothing counts twice. A promise broken to this player already raises the price by 10%, and offers that were too low raise it through `heat`. While they do, the agent's view leaves them out for this player and still counts them for the other clients. `asks` does not know the view, so arbitration, qualifying offers, offer sheets and other clubs are not affected. Entry-level contracts are not either.

`League.pastOffers` keeps your last eight offers to a player for two years, with the answer and what was asked in return (`offers.mts`).

Measured on 200 players with a manager who raises an offer step by step from 94% of the price: 184 sign with a neutral agent for 97.3% of the price. With a good view 200 sign for 96.0%, with a poor one 132 for 98.4%, and with a very poor one 120 for 99.1%. Over two or three seasons in three careers, the memory changed what the same manager paid by 0.2 to 0.4% of salaries.

## Promises

An offer can hold one promise. It is a line in the offer, and the game checks it without asking. The sizes are our own design.

| Promise                              | Off the price, at most | Checked                        |
| ------------------------------------ | ---------------------- | ------------------------------ |
| Top two lines, or the top pair       | 7%                     | In the lineup in 7 of 10 games |
| 17 minutes a game, 21 for defensemen | 6%                     | Average of the last 10 games   |
| Power play                           | 5%                     | On a unit in 7 of 10 games     |
| Penalty kill                         | 3%                     | On a unit in 7 of 10 games     |
| Half of the starts, for goalies      | 7%                     | The last 10 games              |
| The playoffs                         | 7%                     | When the regular season ends   |

- Only players who want a big role, or to win, lower their price (`promiseWorth`). It counts half when it would come true anyway.
- It runs for one season. An extension's promise starts with the new deal.
- Games missed or cut short through injury or a suspension do not count. A game with the affiliate or in the stands does.
- After 8 games the player says once if it is not being kept. It is in your inbox and the calendar. The message says until when: 21 more days. From then on only the latest 5 games count, so putting it right in time saves the promise. If not, it is broken. The Lines and Ice time pages list what you promised.
- The assistant keeps promises (`bestLines` and `repairLines` in `lines.mts`, `startFor` in `goalies.mts`). Best lines moves as few players as it can. For minutes it goes step by step: a top line or pair, the power play, the first line, the penalty kill. An open spot goes first to whom it was promised. A goalie with a promise gets half of the starts while the assistant decides. Lines you saved are never rearranged, so a new promise needs Best lines or your own change.
- A broken promise costs 12 morale at once and pulls morale down for as long as it is remembered, which is until the end of next season. That player asks for 10% more, and every other promise you make is worth half. A kept one adds 6 morale.
- A trade ends a promise. Other clubs make none.

## Clauses

| Kind              | Trade                       | Affiliate |
| ----------------- | --------------------------- | --------- |
| Modified no-trade | Blocked to the listed clubs | Allowed   |
| No-trade          | Blocked                     | Allowed   |
| No-movement       | Blocked                     | Blocked   |

- A clause signed before age 27 starts at 27 (`from`).
- The list comes from the player's own preferences and is renewed each summer.
- `size` without `clubs` means the source did not say which clubs. It is treated as blocking until the player agrees.
- **Asking to waive** looks at how good the club is, the role, home, morale and the person. The answer holds 14 days, for that club only. A refusal costs 3 morale and can be asked again after 30 days. The contract does not change.
- **Commissioner tools** (Settings) change the contract itself.

## Trades

`judge` builds the league as it would be after the trade, with your roster moves and the other club's, and checks that. Problems on your side come with fixes you can add to the proposal. A club over the cap may make a trade that lowers its payroll. Retained salary: at most half of a salary, three players per club, two clubs per player and 15% of the cap in total (`retainLimit`).

## Measured

`node scripts/talklab.mjs --seed=1 --summers=2` makes 200 players the same offer. Seeds 1 to 3:

|                                                       | Before M12 | Now       |
| ----------------------------------------------------- | ---------- | --------- |
| Sign for 97% of the opening price                     | 100%       | 42 to 45% |
| Sign for 94% of it                                    | 34 to 37%  | 16 to 19% |
| Would sign for terms 10% or more apart with two clubs | 28 to 39%  | 72 to 76% |

The opening price itself is always accepted. That is what asking for it means.

A club keeps an unsigned draft pick until the camp at which the player is 22 (`rightsUntil`). `entryDeal` decides who is one: drafted, and never under contract. The yearly growth line says nothing about that, because everyone gets one. A restricted free agent is kept until the next camp. `advance` stops once for every offer sheet or refusable award (`waiting`), and on the day before camp (`lastCall`).

## December 2026 opening contracts

Only new supplied starts use the [M33 evidence](validation/M33.md). Club estimates on the cap sheet end at the July 1 contract rollover. They do not reduce wages. Future commitments include the portion of affiliate contracts above the burial allowance. The simplified buyout spreads two thirds of all remaining charges including a signed extension across twice the signed term, rounded to $25,000 per season.
