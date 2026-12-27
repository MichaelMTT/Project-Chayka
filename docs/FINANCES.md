# Finances and the owner

Since 0.3.0. The rules are in `src/renderer/sim/franchise/office.mts`. The pages Finances and Owner only show them.

Only your club has books. Other clubs keep to the cap and do not run out of money.

**The numbers are design choices**, not measurements. They are shares of the salary cap, so they grow with the league. They were set so that an average club at the usual ticket price ends a season a little above zero.

## Money

| Share of the cap in a season | |
| --- | --- |
| Tickets, at the usual price with 90% of 18,000 seats sold | 80% |
| Food and drink | 20% |
| Sponsors, more when interest is high | 30% |
| Television and league | 45%, more in a league with fewer than 82 games |
| Arena, travel and offices | -60% |
| Salaries, buyouts and retained salary, staff | what you pay |

- Salaries, television and offices are booked every day of the regular season. Tickets, food and sponsors are booked per home game. Playoff tickets cost half as much again.
- Everyone under contract is paid in full, also in the affiliate. What gives cap relief does not save money.
- **Fan interest**, 0 to 100, follows the record slowly. A higher ticket price holds it back. It moves attendance and sponsors.
- **The ticket price** can be 60% to 160% of the usual one. The page shows what a price does before you set it.
- The forecast keeps today's contracts, price and interest, and leaves out the playoffs.

## Owner

At training camp the owner sets three goals: one for the standings or the playoffs, from the strength of your lineup against the others, one for the result, and one for attendance or for games by players of 22 or younger. After the championship final they are judged.

- Trust, 0 to 100, goes up or down by what each goal is worth. A championship adds 20.
- A club too weak for the playoffs is asked for one place better than its strength today, and one better than last season.
- Falling three places or more in the league and missing the playoffs costs 8 trust.
- Trust sets the staff budget: 3% to 8% of the cap. Hiring above it is refused.
- An empty bank after the season is filled by the owner and costs 8 trust. Money above 60% of the cap is taken out.
- Nobody is fired over low trust.

## Older careers

A career from before 0.3.0 opens its books on its next day, with 25% of the cap in the bank. That season is marked with the date the books were opened. Goals start at the next training camp. The career format did not change.

## Trust of a club that falls

Until issue 64 the place asked for followed the club down, so an owner was happier each year. Clubs from the middle of 32 that nobody ran, 4 seasons, stand-in engine, without affiliate games. The seeds differ, so compare the direction, not the decimals.

| Season against the one before | Trust before the change, 24 careers | After, 12 careers on new seeds |
| --- | --- | --- |
| In the playoffs | +15.6 | +8.9 |
| Out, fell three places or more | +4.6 | −12.0 |
| Out, about the same place | +3.7 | +2.4 |
| Out, rose three places or more | +12.8 | +17.0, two seasons only |

## Checked

`node scripts/moneylab.mjs 5 10 --from=40`, stand-in engine, 5 careers of 10 seasons with 16 clubs. The assistant runs the club, and in summer it is run like the others. Every season's closing balance is the next one's opening balance, and nothing regular is paid after the regular season.

| Place in a league of 16 | Result, share of the cap | Seats sold |
| --- | --- | --- |
| 1 to 4 | 16% | 91% |
| 5 to 12 | 6% | 89% |
| 13 to 16 | 1% | 84% |

Goals met: place 20 of 31, result 40 of 50, attendance 20 of 25, playoffs 7 of 14, young players 10 of 25, playoff round 2 of 5.
