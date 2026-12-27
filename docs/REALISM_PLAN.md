# Realism plan

Written 2026-12-26 from the first test complaints and the code on `main` (`b15cd37`). When two goals conflict, the one closer to the NHL wins.

**How it was measured:** real lineups, 32 clubs, 82 games. Three Montréal seasons on the live engine and four on the quick stand-in, four careers of three years for player movement, and 1,312 separate live games for injuries. The user's club did only what the assistant does. Nobody played these builds by hand for this document.

## What to do first

1. **Fix the roster assistant.** It puts good players on waivers while weaker ones stay.
2. **Rotate goalies**, for the user's club and for the others.
3. **Stop clubs trading their best players.** About one star in five changes club every year.
4. **Tune scoring to the NHL.** Until now the target was NHL 27, which has too many shots and saves. See [SIMULATION_REALISM](SIMULATION_REALISM.md).
5. **Give careers room to differ.** Every new career starts with the same ratings and almost the same ceilings.

## Where the game stands

| Area | State |
| --- | --- |
| Match engine, tactics, special teams, faceoff plays | Done, M1 to M8 |
| Growth by type, goalies, scouting, draft classes, staff effects, morale, ceilings, staff negotiations, career history | Done, J1 to J19 except J15 |
| Roster assistant, goalie plan, ice time, injuries, NHL scoring, world variation, salary cap, league rules | Done, M17 to M23 and M26 |
| Junior and college pages, scenarios, rules by era, Windows beta updates | Done |
| What abilities do on the ice (M9), other clubs' coaches (M10) | Not started |
| Trades (M11) | Not started as a session. The basics work |
| Contracts and free agency (M12), promises (J15) | In work, by jsim19 |
| Long careers (M13), leagues abroad and moving there (M14, M15) | Not started |

## The 17 complaints

**Bug**: works against its own purpose. **Missing**: no code. **Too weak**: exists, but does not do enough.

| # | Complaint | Verdict | Cause | Session |
| --- | --- | --- | --- | --- |
| 1 | Cannot set ice time | Missing | The engine gives every club the same line shares: 29.5, 27, 24 and 19.5%. Only shift length can be set per player | M19 |
| 2 | Assistant waives key players | **Bug** | See [below](#the-roster-assistant) | M17 |
| 3 | Goalies do not rotate | **Bug** | The rule in `setupFor` skips the user's club | M18 |
| 4 | Every world is the same | Confirmed | 726 of 726 players had identical attributes with two different seeds | M21 |
| 5 | More players needed | Confirmed | 760 real players have ratings. All others are invented | M24 |
| 6 | The AHL does not exist | Too weak | It is there as "Affiliates" on the League page, but does not feel like a league | M25 |
| 7 | No staff negotiations | Missing | `hire` signs anyone within the budget at once. Nobody can say no | J17 |
| 8 | Too much player movement | Confirmed | Clubs trade their best players and re-sign too few free agents | M11 |
| 9 | Morale stuck near 60 | Confirmed | 79 to 82% of players end the season between 50 and 70 | J16 |
| 10 | No recap after simulating | Missing | The report page exists, but nothing opens it after a simulation | J13 |
| 11 | Ceilings too close to current rating | Confirmed | From 27 on, nobody starts with room to grow | J14 |
| 12 | Simulating a phase stops, no auto-fix | Missing | `advance` stops at the first roster problem | M17 |
| 13 | Promises in contract talks | Missing | An offer is salary, years and a clause | M12, J15 |
| 14 | Key players hurt more often | Confirmed | Risk follows ice time. Playing style hardly matters | M20 |
| 15 | Contract talks are a chore | Confirmed | Little room to move and no rival offers | M12 |
| 16 | Cap growth is a fixed percentage | Confirmed | `capGrowth` is 4% every year | M23 |
| 17 | Inbox on the main screen | Too weak | Home lists the 12 newest messages in its last section. They cannot be answered there | J13 |

## What was measured

| | Game now | NHL | Target |
| --- | --- | --- | --- |
| Games of the user's starting goalie | 82 in 5 of 7 seasons, 80 in another | Most in 2024–25: [63](https://www.hockey-reference.com/leagues/NHL_2025_leaders.html) | 45 to 62 |
| Other clubs' starting goalies | Median 67 to 70, most 79 | Five goalies played 60 or more | Median near 52, about five over 60 |
| Opening-day waivers if every club used the assistant | 34 players at 17 clubs | – | Nobody better than a player who stays |
| Trades a year | 56 to 83 | [139 listed for 2024–25](https://capwages.com/trades/2024-25), date range not stated | More trades, but of smaller players |
| Players rated 88+ who change club in a year | 22% | No source yet | Under 10% |
| Unrestricted free agents who stay | 42%, rated 86+ 64% | No source yet | Set after counting real rosters |
| Same club on two opening nights | 62 to 68% | No source yet | Set after counting real rosters |
| Room to grow at 24 to 26 | 65% have two points or less | – | Median 3 to 4 |
| Room to grow from 27 on | Nobody has any | – | A little until 29, for some |
| Morale, middle half of players | 56 to 67 | – | About 45 to 75 |

A target without an NHL figure is our own choice. **M11 starts by counting real rosters on two opening nights**, so its targets are not guesses.

### The roster assistant

`upkeep` in `src/renderer/sim/franchise/season.mts` counts centres and wingers separately and wants 4 and 8. Many real lineups have 6 centres and 6 wingers. The assistant then calls up or signs weak wingers and waives good centres, although centres can play on the wing. It also waives a third goalie without asking.

- In all 7 Montréal seasons it waived a goalie rated 80, and in 6 of 7 also a centre rated 82 or 83.
- It acts at once. There is no list to approve and no way back.
- Other clubs' cuts skip waivers: `upkeep` sends them straight down. Only the user takes the risk.

### Injuries

1,312 live games, 318 injuries:

| Group | Minutes a game | Per 1,000 player games | Per 1,000 hours |
| --- | --- | --- | --- |
| Forwards, 17 minutes or more | 18.5 | 6.1 ± 0.8 | 19.8 |
| Forwards, under 13 minutes | 11.0 | 3.7 ± 0.6 | 20.2 |
| Defensemen, 21 minutes or more | 23.0 | 11.2 ± 1.5 | 29.3 |
| Physical rating 86 or more | 17.0 | 7.0 ± 0.6 | 24.7 |
| Physical rating under 80 | 15.8 | 5.5 ± 0.8 | 21.0 |

Per hour, stars are not hurt more. Per game they are, because they play more. What is missing is the cost of a hard style: only the player who is hit can be hurt, never the one who hits, and a fight hurts nobody. Defensemen suffer most because blocked shots carry a high risk. In the NHL [forwards have the highest rate](https://www.ebsco.com/articles/sports-and-leisure/c0a40fff-0471-5748-be33-a28ebfd82750/the-epidemiology-of-professional-ice-hockey-injuries-in-the-national-hockey-league-a-retrospective-analysis-from-2012-to-2023), so that needs correcting too.

Since M20 (engine 0.16.0) the one who hits and both players in a fight can be hurt, and blocked shots hurt fewer. Over 7,700 games, per 1,000 hours: physical fourth-liners 28.4 ± 3.6, skilled first-liners 18.5 ± 1.8, forwards 21.4 ± 0.7, defensemen 20.7 ± 0.8. Whole seasons give 10.7 injuries a club. `scripts/injurylab.mjs` measures it.

### Player movement

There are fewer trades than in the NHL, but the wrong players move. `tryTrade` in `src/renderer/sim/franchise/clubs.mts` picks its target from the **eight best** players a club could move. After three years only 48% of the stars are still with their first club. `keepOwn` adds to it: an unrestricted player stays with a chance of 20 to 82% before age, mood and home club count.

### Contract negotiations

Fixed in M12. Before it, a player opened 4 to 12% above the price and settled at 90 to 97% of it. An offer of 97% of the opening price signed all of 200 players. Nobody else bid during negotiations. Now 42 to 45% sign for that, and other clubs bid. See [CONTRACTS](CONTRACTS.md#negotiations).

## Rules that are out of date

The full list is in [LEAGUE_RULES](LEAGUE_RULES.md). These matter most:

The game starts in 2026–27, when the NHL's [new agreement](https://www.nhl.com/news/nhl-new-collective-bargaining-agreement-details) begins.

| Rule | Game | NHL from 2026–27 |
| --- | --- | --- |
| Games | 82, up to 84 can be chosen | 84 |
| Longest contract | 8 years for everyone | 7 with the own club, 6 elsewhere |
| Cap in 2027–28 | $108.2 million | [$113.5 million projected](https://thescore.com/nhl/news/3205832) |
| Cap in the playoffs | No separate rule | The dressed lineup must fit |
| Salary retained twice | No waiting time found | 75 regular-season days apart |
| Waiver exemption | Under 23 and under 160 games, or an entry deal | [By age at signing](https://www.puckpedia.com/salary-cap/waivers), with other limits for goalies |

Session M26. Check each against the full text before building it.

## Sessions

The sessions, their order and when each is done are in [TEAM_PLAN](TEAM_PLAN.md#sessions). This page keeps the causes and the numbers.

## Interactions to check

| Change | Can break |
| --- | --- |
| Goalie rotation | Goalie growth (J5), morale of backups, awards |
| Ice time | Growth, morale, points, injuries, promises |
| Ceilings and variation | Strength of the league, salaries, trade value, the draft |
| Fewer star moves | Clubs over the cap, weak clubs that never recover |
| Negotiations and promises | Payroll, arbitration, offer sheets |
| Cap that can fall | Clubs over the cap in summer, buyouts, extensions already signed |
| More players and AHL games | Save size, time to simulate a day |

## Not checked

- NHL figures for roster turnover, stars who move and injuries per club. No reliable source was found.
- Whether these complaints also appear with invented players.
- How the pages look. Statements about pages come from the code.
