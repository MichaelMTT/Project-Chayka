# Finances and the owner

Since 0.3.0. The rules are in `src/renderer/sim/franchise/office.mts`. The pages Finances and Owner only show them.

Only your club has books. Other clubs keep to the cap and do not run out of money.

**The numbers are design choices**, not measurements. They are shares of the salary cap, so they grow with the league. They were set so that an average club at the usual ticket price ends a season a little above zero.

## Business operations

New careers with more than 40 games delegate ticket policy by default. Staff choose Access, Renewals or Premium from estimated market demand and interest. The GM can select a policy directly or hand it back. Market estimates vary by club and are simulated. They are not published attendance or ticket data.

Season tickets are locked at camp. Each home date recognizes that share at its original price. Single-game sales use the current policy. Changing the policy cannot revise previous gates. Average regular-season prices and interest affect renewals at the next camp. Playoff dates are sold separately.

The staff budget protects opening commitments. In careers with ticket policies, hockey goals can earn up to 0.5% of the review season’s cap in extra staff authority for the following season. Goal weights and close finishes determine the earned amount. Spending is limited to 0.5% of the current cap and one quarter of cash in reserve, allowing for any separate approved request. A cash shortage can restrict new offers without changing the award, trust or signed contracts. During camp or the regular season the owner can authorize another 0.5% of the cap for staff once per season, with trust of 45 or more and four times the combined request and earned award in cash. Only actual salaries use money. The league's player salary cap is independent.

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

The original terms apply automatically at the first game. A single counter costs two to four trust and eases the annual team target for the agreement. The multi-season plan sets the direction. The owner scores hockey goals once after each final. Business results, attendance and ticket choices carry no weight.

- Competitive goals use league finish, playoff qualification or a series win. With one missing centre or defenceman and a veteran option in the system, the owner can ask for a full group at ten minutes each in one fifth of the schedule. Otherwise a second target asks for regular-season wins scaled to the schedule and club direction. With at least 40 games in each schedule and a prior scoring or defensive gap of 0.15 goals per game or more, address the larger weakness instead. Close half the gap to the previous league average, up to 0.20 goals a game.
- When ready young skaters project into the lineup, a player aged 22 or younger earns one appearance for each regular-season game with meaningful ice time. Forwards need 16 NHL or 15 AHL minutes and defencemen need 21 NHL or 20 AHL minutes. Targets reflect eligible skaters at camp and fall with injury absences. No eligible opportunities means no penalty or reward for that goal.
- Game 20, halfway and the deadline are progress reports. The staff estimate shows what the current results would earn. Close finishes earn partial credit. The championship adds 20 trust.
- Loading an earlier career retires active profit and attendance targets without adding new work midseason. Historical reviews remain intact. Missing awards default to zero. Ticket policies persist across camp.

## Annual reviews in older careers and schedules of 40 games or fewer

At training camp the owner sets hockey goals using roster strength, last season’s performance and available young skaters. They are judged after the final.

- Trust, 0 to 100, goes up or down by what each goal is worth. A championship adds 20.
- A club too weak for the playoffs is asked for one place better than its strength today, and one better than last season.
- Falling three places or more in the league and missing the playoffs costs 8 trust.
- Trust sets the staff budget: 3% to 8% of the cap. Hiring above it is refused.
- An empty bank after the season is filled by the owner without a trust penalty. Money above 60% of the cap is taken out.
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
