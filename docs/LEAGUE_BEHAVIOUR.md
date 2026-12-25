# How the league runs itself

Rules live in `sim/franchise/clubs.mts` (clubs run by the computer), `market.mts`, `season.mts` and `create.mts`. They are Blue Line's own design. NHL 27 was only measured from outside, in one season of test saves.

## Contracts
- Clubs settle expiring deals best player first, with room kept for the rest of the roster. Good and restricted players mostly stay. Rebuilding clubs let older ones go.
- Good players ask for 5 to 8 years, few deals run past age 37, and long deals cost a little more because the cap rises.
- Unsigned players lower their price every week from July 1. This applies to the user's offers too.
- Clubs under the salary floor pay 15% more, or take a contract another club wants gone and get a third-round pick with it.
- Clubs may buy out one badly overpaid veteran each summer. They keep at most 50 contracts.

## Trades between other clubs
About 55 to 75 a year: most before the deadline, at the draft and in early July. Near the deadline, clubs low in the table sell expiring contracts for picks and prospects. Trades of players rated 83 or more appear in News.

## Retirement
Decided when a contract ends, from age 33. Older and weaker players stop sooner. Nobody retires during a contract. Unsigned players may also stop at camp.

## Draft classes
Each class has its own strength and depth. About 17 of 248 start with a ceiling of 85 or more. Ceilings then move once a year until 24, so some first-rounders fail and a few late picks break through.

## Tools
- `scripts/leaguelab.mjs [careers] [seasons]` measures all of this. It uses a score-only stand-in unless `--engine=live` is given, so do not judge games by it.
- `scripts/tunelab.mjs [games]` sets the match engine beside `docs/validation/nhl27-targets.json`.

## Known gaps
- Rounds 3 to 7 still produce too few NHL players: under 1% play four years after the draft, and their share of rosters grows slowly. In NHL 27 they fill about 30% of rosters.
- Clubs have no memory of each other, no three-way deals, and players do not ask for trades.
- The user is not held to the salary floor.
- The engine has fewer faceoffs (57 a game, NHL 27 has 86), fewer assists, and too many points for defenders. Faceoffs were left alone on purpose, because more whistles would slow a watched game.

## Measured on 24 December 2026

| | Before | Now | NHL 27 save |
| --- | --- | --- | --- |
| Trades between other clubs, a season | 0 | about 60 | not measured |
| Best unsigned player at camp | 91 to 95 | 72 to 74 | 80 (in season) |
| Clubs under the salary floor | 5 to 8 | 0, once 2 of 32 | 0 |
| Payroll, share of the cap | 85% | 91% in season 7 | 92% |
| Players over 34 | 4.5% | 11% in season 7 | 12% |
| Players rated 90 or more, season 1 to 6 or 7 | 18 to 41 | 15 to 26 | other scale |

- League rows: 6 careers for 6 seasons before, 5 careers for 7 seasons now, on the stand-in (`league-long.json`). A run of 7 other careers for 10 seasons, made just before the last camp fix, reached 31 players rated 90 or more and then slowed.
- `careers-0.4.0.json`: 2,133 games on the real engine with 8 clubs, no failed games and no broken rules.
- `league-live.json`: 4 full leagues of 32 clubs on the real engine, up to 2 seasons, made before the last camp fix.
- `engine-0.4.0.json`: 1,968 games. Goals 6.16 (NHL 27 6.03), shots 66.3 (66.5), save percentage .912 (.911), power play 20.0% (18.9%).
