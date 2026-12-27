# Player value

Goals above replacement (GAR) and wins above replacement (WAR), model version 2. Code: `src/renderer/sim/analytics/value.mts`. It is shown on the Value tab of Analytics and on player pages.

This is not a rating. **The model reads only statistics from games**, never overall, potential or abilities. Overall says how good a player is. Value says what the player did this season, luck included.

## Parts

Each part is goals above an average player in the same ice time.

| Part | How |
| --- | --- |
| Even-strength offence | Expected goals for while on the ice, against the league rate. A forward gets 24% and a defenseman 14%, so a full unit adds up to 100%. 30% of the credit follows the player's own chances |
| Even-strength defence | The same for expected goals against. 16% for a forward, 26% for a defenseman |
| Finishing | Goals above the player's own expected goals. At 220 shots it counts for half |
| Power play, penalty kill | The club's result per minute against the league, shared by ice time |
| Penalties | Penalties drawn less penalties taken, at 0.17 goals for two minutes. Coincidental penalties count as taken only |
| Goaltending | Expected goals against minus goals against. A small sample counts for less |

On-ice results count for half at 350 even-strength minutes.

**Replacement level**, in goals per 60 minutes below average: forwards 0.30, defensemen 0.18, goalies 0.85. A replacement is the best free agent or minor leaguer a club could call on, about 70 to 73 overall. The levels were set from the swap tests on seeds 1 to 3.

**Wins.** GAR divided by goals per win, which follows from the season's scoring with an exponent of 2.05. It was 5.1 to 5.9.

**Error.** One standard deviation from shot luck and shared credit. Do not rank players who are closer than that.

## What was checked

`node scripts/warlab.mjs`, live engine 0.6.0, model 2, 16 clubs. Seeds 4 and 5 were not used to set anything. Files: `docs/validation/war-2-seed4.json` and `docs/validation/war-2-seed5.json`. In brackets: model 1 on engine 0.4.0.

| Question | Seed 4 | Seed 5 |
| --- | --- | --- |
| Do values add up to the club's goal difference? Correlation | 0.95 (0.92) | 0.95 (0.98) |
| Does a goalie's value follow the goalie's rating? | 0.86 (−0.38) | 0.72 |
| First half against second half, forwards | 0.51 (0.64) | 0.62 (0.61) |
| The same for defensemen | 0.16 (0.58) | 0.19 (0.50) |
| The same for goalies | 0.62 (−0.14) | 0.36 (0.28) |
| Does value in one half predict the club's other half? | 0.71 (0.61) | 0.78 (0.70) |
| Does plain goal difference predict it? | 0.68 (0.65) | 0.86 (0.74) |

**Swaps.** The same games are played twice with the same seeds, once with a club's best players and once with replacements. Goals lost per game, with one standard error, from 1,280 games for each seed:

| Replaced | Model | Seed 4 | Seed 5 |
| --- | --- | --- | --- |
| Best three forwards | 0.53, 0.49 | 0.74 ± 0.15 | 0.77 ± 0.14 |
| Best two defensemen | 0.20, 0.20 | 0.72 ± 0.15 | 0.42 ± 0.15 |
| Goalie | 1.17, 1.02 | 0.97 ± 0.16 | 0.58 ± 0.15 |

**What engine 0.6.0 changed.** Expected goals used to include the ratings of the shooter and the goalie. A good goalie seemed to face easy shots and got no credit, and the skaters in front got it instead. Goalie value was therefore mostly luck. Now it is the goalie's own.

## What this means

- **Top skaters are undervalued**, defensemen most. The model gives them 0.2 to 0.5 goals a game less than the swaps do.
- **Goalies are valued a little too high** on seed 5, by almost three standard errors, and within the error on seed 4.
- **Defensemen' values hardly repeat** within a season. Read them as what happened.
- The model predicts a club's results about as well as goal difference does, not better.
- With 16 clubs there are only 16 to 18 goalies in each check, so those correlations are rough.
- In the season in which a career moves to engine 0.6.0, both kinds of expected goals are mixed. The next season is clean.

## Not in the model

- Quality of teammates and opponents, and where shifts start.
- Faceoffs, shootouts and playoff games.
- Different baselines for other leagues, because there are none yet.
- Real hockey. Everything was checked against this game's own engine.

## How clubs use it (0.2.2)

Two questions were asked before clubs were allowed to use value.

**Does value say more about a player than the rating does?** No. `node scripts/regardlab.mjs 3` plays the same season twice, the second time with the players dealt out to other clubs. What a player did beyond the rating in one season hardly comes back in the other:

| | Players | Correlation |
| --- | --- | --- |
| Forwards | 1,112 | 0.04 |
| Defensemen | 606 | 0.06 |
| Goalies | 87 | 0.03 |

What repeats between two halves in the table above is mostly the teammates, who are the same in both halves of a season. A club that paid for it would pay for somebody else's work. So clubs do not look at a player's value, and neither should you when you buy.

**What is a point of rating worth on the ice?** That depends on the place in the lineup. `node scripts/liftlab.mjs 4800` plays the same games with one unit made weaker. Goals over 82 games for one point of quality in one player, with one standard error:

| | Measured | Used by clubs |
| --- | --- | --- |
| First to fourth line | 1.43 ± 0.18, 0.86 ± 0.25, 0.58 ± 0.24, 0.11 ± 0.21 | 1.4, 0.9, 0.55, 0.2 |
| First to third pair | 0.97 ± 0.29, 0.68 ± 0.38, 0.17 ± 0.34 | 0.95, 0.65, 0.35 |
| Goalie who plays every game | 2.95 ± 0.46 | 2.4 for the starter, 0.6 for the backup |

Clubs add this up for their whole lineup (`src/renderer/sim/franchise/lift.mts`):

- **Free agents:** the one who adds most goals for the money, instead of the one furthest above the last player who dresses.
- **Trades:** a club buys only what makes its lineup better. A contender asks for more when a deal leaves a hole, and rebuilding clubs do not mind.
- **Own contracts:** the players the lineup would miss most come first.

**Do they get better?** `node scripts/clublab.mjs 6 5` lets clubs with the new judgement play in the same leagues as clubs with the old one, 12 leagues of 16 clubs and 41,741 games. Lead in points per club, with one standard error: 2.0 ± 1.6, 2.0 ± 1.7, 2.2 ± 1.0, 3.1 ± 1.8 and 4.7 ± 1.0 in seasons one to five.

**Does the league stay healthy?** Yes. Two careers of 50 seasons on the live engine: 17,724 games, no club over the cap, no problem found. Four leagues of 32 clubs over 31 seasons with the stand-in engine, last ten seasons against 0.2.0:

| | 0.2.0 | 0.2.2 |
| --- | --- | --- |
| First to fourth line | 88.6, 83.6, 80.4, 78.3 | 88.4, 83.3, 80.3, 77.7 |
| Starter and backup | 87.0, 82.1 | 86.5, 81.0 |
| Payroll against the cap | 94.2% | 90.5% |
| Bought-out salary against the cap | 1.3% | 1.1% |
| Trades a season | 75 | 69 |

Clubs spend less on backups and fourth lines, as they should by the table above, and leave more cap space.

Files: `docs/validation/league-0.2.2.json`, `docs/validation/careers-0.2.2.json`, `docs/validation/regard-0.6.0.json`, `docs/validation/lift-0.5.0.json` and `docs/validation/clubs-0.2.2.json`.
