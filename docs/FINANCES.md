# Finances and the owner

Since 0.3.0. The rules are in `src/renderer/sim/franchise/office.mts`. The pages Finances and Owner only show them.

Only your club has books. Other clubs keep to the cap and do not run out of money.

**The numbers are design choices**, not measurements. They are shares of the salary cap, so they grow with the league. They were set so that an average club at the usual ticket price ends a season a little above zero.

## Business operations

New careers with more than 40 games delegate ticket policy by default. Staff choose Access, Renewals or Premium from estimated market demand and interest. The GM can select a policy directly or hand it back. Market estimates vary by club and are simulated. They are not published attendance or ticket data.

Season tickets are locked at camp. Each home date recognizes that share at its original price. Single-game sales use the current policy. Changing the policy cannot revise previous gates. Average regular-season prices and interest affect renewals at the next camp. Playoff dates are sold separately.

The staff budget protects opening commitments. During camp or the regular season the owner can authorize another 0.5% of the cap for staff once per season, with trust of 45 or more and four times the request in cash. Only actual salaries use money. The league's player salary cap is independent.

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

## Owner agreements

In new careers with more than 40 games, the owner sets a two or three season direction. Rebuilding clubs pursue a league place. Contending clubs aim for the playoffs or a series win. Building clubs work toward a playoff place by the last year. The owner reviews the club's finish when the agreement expires.

Agree before the first game or let the original terms take effect automatically. Counter once to lower the annual financial target by 2% of that season's cap. This costs two to four trust immediately, depending on involvement. Spending affects both the staff budget and financial target. Patience affects the term and the loss for missed goals. Ambition affects sporting targets. The owner's priority affects goal weights. These are simulation choices.

Only available young players in a projected lineup who remain eligible through the regular season inform the development target. Game 20, halfway and the deadline generate reports. Only the final settles performance. Close finishes can earn partial credit and winning the championship adds 20 trust. The owner covers deficits without a second charge. There is no separate penalty for falling in the standings or a dismissal.

## Annual reviews in older careers and schedules of 40 games or fewer

At training camp the owner sets three goals: one for the standings or the playoffs, from the strength of your lineup against the others, one for the result, and one for attendance or for games by players of 22 or younger. After the championship final they are judged.

- Trust, 0 to 100, goes up or down by what each goal is worth. A championship adds 20.
- A club too weak for the playoffs is asked for one place better than its strength today, and one better than last season.
- Falling three places or more in the league and missing the playoffs costs 8 trust.
- Trust sets the staff budget: 3% to 8% of the cap. Hiring above it is refused.
- An empty bank after the season is filled by the owner and costs 8 trust. Money above 60% of the cap is taken out.
- Nobody is fired over low trust.

## Older careers

A career from before 0.3.0 opens its books on its next day, with 25% of the cap in the bank. That season is marked with the date the books were opened. Goals start at the next training camp. The career format did not change.

## Trust of a club that falls under annual reviews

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
