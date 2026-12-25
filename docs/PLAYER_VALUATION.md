# Player value

Goals above replacement (GAR) and wins above replacement (WAR), model version 1. Code: `src/renderer/sim/analytics/value.mts`. It is shown on the Value tab of Analytics and on player pages.

This is not a rating. **The model reads only statistics from games**, never overall, potential or abilities. Overall says how good a player is. Value says what the player did this season, luck included.

## Parts

Each part is goals above an average player in the same ice time.

| Part | How |
| --- | --- |
| Even-strength offence | Expected goals for while on the ice, against the league rate. A forward gets 24% and a defender 14%, so a full unit adds up to 100%. 30% of the credit follows the player's own chances |
| Even-strength defence | The same for expected goals against. 16% for a forward, 26% for a defender |
| Finishing | Goals above the player's own expected goals. At 220 shots it counts for half |
| Power play, penalty kill | The club's result per minute against the league, shared by ice time |
| Penalties | Penalties taken, at 0.17 goals for two minutes |
| Goaltending | Expected goals against minus goals against. A small sample counts for less |

On-ice results count for half at 350 even-strength minutes.

**Replacement level**, in goals per 60 minutes below average: forwards 0.30, defenders 0.18, goalies 0.85. A replacement is the best free agent or minor leaguer a club could call on, about 70 to 73 overall. The levels were set from the swap tests on seeds 1 to 3.

**Wins.** GAR divided by goals per win, which follows from the season's scoring with an exponent of 2.05. It was 5.1 to 5.9.

**Error.** One standard deviation from shot luck and shared credit. Do not rank players who are closer than that.

## What was checked

`node scripts/warlab.mjs`, live engine 0.4.0, 16 clubs. Seeds 4 and 5 were not used to set anything. Files: `docs/validation/war-1-seed4.json` and `docs/validation/war-1-seed5.json`.

| Question | Seed 4 | Seed 5 |
| --- | --- | --- |
| Do values add up to the club's goal difference? Correlation | 0.92 | 0.98 |
| First half against second half, forwards | 0.64 | 0.61 |
| The same for defenders | 0.58 | 0.50 |
| The same for goalies | −0.14 | 0.28 |
| Does value in one half predict the club's other half? | 0.61 | 0.70 |
| Does plain goal difference predict it? | 0.65 | 0.74 |

**Swaps.** The same games are played twice with the same seeds, once with a club's best players and once with replacements. Goals lost per game, with one standard error, from 640 games for each seed:

| Replaced | Model | Seed 4 | Seed 5 |
| --- | --- | --- | --- |
| Best three forwards | 0.51, 0.47 | 1.00 ± 0.22 | 0.45 ± 0.20 |
| Best two defenders | 0.24, 0.24 | 0.48 ± 0.22 | 0.27 ± 0.20 |
| Goalie | 0.90, 0.88 | 1.08 ± 0.22 | 0.83 ± 0.21 |

## What this means

- The model agrees with the swaps within their error, except for forwards on seed 4, where it gives 0.5 goals too little. It may undervalue top skaters.
- **It does not predict a club's results better than goal difference does.**
- **Goalie values are mostly luck within one season.** They hardly repeat from one half to the next, and hardly follow the goalie's overall. They are also large, up to 16 wins, because a replacement goalie costs so much in this engine. Read them as what happened.
- With 16 clubs there are only 16 or 17 goalies in each check, so those correlations are rough.

## Not in the model

- Penalties drawn, which the game does not record.
- Quality of teammates and opponents, and where shifts start.
- Faceoffs, shootouts and playoff games.
- Different baselines for other leagues, because there are none yet.
- Real hockey. Everything was checked against this game's own engine.

Clubs run by the computer do not use these values. They judge players by rating, age and contract. Using value there is planned for 0.2, see the [roadmap](../ROADMAP.md).
