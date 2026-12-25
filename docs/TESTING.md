# Testing

## Checks

| Command | What it covers | Time |
| --- | --- | --- |
| `npm run typecheck` | Types | 2 s |
| `npm run test:js` | Rules, engine, viewer, saving, value model, documents | 10 to 30 s |
| `npm run smoke` | Opens the built app, starts a career, visits every page, plays a week and loads the career again after a restart | 15 s |
| `node scripts/careerlab.mjs 6 4` | Six careers on the live engine, checked after every season | 1 min |
| `node scripts/leaguelab.mjs 4 10` | Contracts, ages and trades at full size, with a fast stand-in for the engine | 75 s |
| `node scripts/warlab.mjs` | The value model | 1 min |
| `node scripts/liftlab.mjs` | What a rating point is worth by place in the lineup | 3 min |
| `node scripts/regardlab.mjs 2` | Whether value follows a player to another club | 1 min |
| `node scripts/clublab.mjs 6 5` | New club judgement against the old, in the same leagues | 10 min |
| `node scripts/moneylab.mjs 5 10` | Money and owner goals of one club over ten seasons | 1 min |
| `node scripts/worldlab.mjs` | A season of the prospect leagues: scoring, leaders, size | 1 s |
| `node scripts/feedbacklab.mjs 480` | What a usual game looks like, for the notes after a game | 16 s |
| `node scripts/extralab.mjs 820` | What the extra-attacker unit is worth | 30 s |
| `node scripts/starlab.mjs` | How many stars draft classes produce, and why | 1 min |

CI runs the build and the tests.

`careerlab` checks that no computer club is over the cap or the roster limit, every club can dress, everyone plays the same number of games, goals and wins add up, every season ends and the career can be saved and read. The user's club is run by the assistant.

## Long careers

| Run | Result |
| --- | --- |
| 6 careers, 4 seasons, 8 clubs, live engine | 4,262 games, no crash, no problem. `validation/careers-chayka-m1.json` |
| 4 leagues, 10 seasons, 32 clubs, stand-in | Stable. `validation/league-10-seasons.json` |
| 2 leagues, 31 seasons, 32 clubs, stand-in | Stable except for star players, see below. It was meant to reach 50 and hit its 15-minute limit. `validation/league-31-seasons.json` |
| 2 careers, 50 seasons, 8 clubs, live engine, before the fix below | 17,717 games, no crash, **7 of 100 seasons broken**. `validation/careers-50-seasons.json` |
| The same after the fix | 17,726 games, no crash, no problem in 100 seasons. `validation/careers-50-seasons-fixed.json` |

**What the 50 seasons found.** From 2069 one computer club was over the cap, in the end by $401 million. It forgot its buyouts when it extended players, was over the cap in camp, and bought out more players each year. Clubs now count buyouts, and one with more than 12% of the cap in buyouts gives players away instead. In eight stand-in leagues of about 25 seasons, buyouts now peak at 12 to 15% of the cap.

**What the 31 seasons found.** Players rated 90 or more fall from about 30 to about 10 in the league, and the top scorer's points fall with them. The average overall stays at 80. Fixed in 0.1.2: four such leagues now average 25 of them in their last ten seasons, and never fewer than 21, see [SIMULATION_REALISM](SIMULATION_REALISM.md).

**Size and speed.** A career with 8 clubs grows from 0.5 MB after one season to 10.3 MB after 50, mostly statistics of retired players. With 32 clubs the players take 3.3 MB after five seasons, and a season took 15 s to simulate instead of 9, with the stand-in. No 50-season career has been played with 32 clubs.

## Not tested

- Long careers in the window itself. The labs run the same rules without the pages.
- A person clicking through the installer, and Windows PCs other than the one used here and GitHub's.
