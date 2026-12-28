# Simulation realism

How close the game is to the NHL and to its older targets, with the file each number comes from. Totals are per game for both clubs unless stated.

## Game totals today, beside the NHL

Live engine 0.14.0 over whole seasons: 20 seasons each with invented and real lineups, one game day a week, 4,322 and 4,329 games (`node scripts/seasonlab.mjs 20 --from=240 --times=1`, also with `--local`). These seasons were not used to tune. NHL 2024–25 from [Hockey-Reference](https://www.hockey-reference.com/leagues/stats.html), doubled where the source counts one club.

| | 0.13.0, invented | Invented | Real lineups | NHL 2024–25 | Goal of M22 |
| --- | --- | --- | --- | --- | --- |
| Goals | 6.31 | 6.02 | 6.06 | 6.02 | 5.9 to 6.2, met |
| Shots | 72.7 | 57.2 | 57.1 | 56.2 | 54 to 58, met |
| Save percentage | .916 | .898 | .897 | .900 | .897 to .903, met |
| Power-play success | 18.0% | 21.5% | 20.9% | 21.6% | 20.5 to 22.5%, met |
| Goals by defensemen | 12.6% | 14.1% | 14.3% | about 14.4% | 13 to 16%, met |

- **Measure whole seasons.** `tunelab.mjs` plays the first games of a season, where every starter is in goal and rested. Backups play 34 to 36% of the games (M18). An earlier setting that met every goal in `tunelab` gave 6.35 goals over a season. The standard error above is 0.04 goals.
- The numbers of 0.13.0 are from ten seasons, 2,152 games.

The other totals come from opening games, 2,460 for each kind of lineup (`docs/validation/engine-0.14.0.json`, `docs/validation/engine-0.14.0-supplied.json`):

| | Invented | Real lineups | NHL 2024–25 |
| --- | --- | --- | --- |
| Goals, shots | 5.49, 54.5 | 5.68, 55.0 | see above |
| Blocks | 26.7 | 27.4 | about 28, from three clubs |
| Shot attempts | 113 | 114 | no source yet |
| Power plays | 5.8 | 5.8 | 5.4, so a little high |
| Shorthanded goals | 0.16 | 0.15 | no source yet |
| Faceoffs | 61 | 61 | no source yet |
| Hits | 38.9 | 39.7 | no source yet |
| Past 60 minutes | 19.7% | 19.5% | no source yet |

- **What changed in 0.14.0.** Until 0.13.0 the engine was tuned to games simulated by NHL 27: 70 shots and .917. Goals agreed with the NHL only because extra shots and extra saves cancelled out. Defensemen and forwards now block 27 shots instead of 21, a few more miss, and clubs try 114 instead of 126. Each shot is worth more, and distance costs less, so defensemen score more. A power play gets better looks.
- **Telling everyone to shoot more** was worth 0.56 goals a game while tuning. The instruction now adds less, and gains 0.20 expected goals, as on 0.13.0 (0.22). Selective shooting costs a club about 0.14 expected goals, as before.
- **Block injuries** are a quarter less likely for each block, because there are a third more blocks.
- **Blocks** in the NHL: [StatMuse](https://www.statmuse.com/nhl/ask/toronto-allowed-blocks) gives 13.7 a game against Toronto, 14.5 against [Detroit](https://www.statmuse.com/nhl/ask/detroit-allowed-blocks) and 14.7 by [Pittsburgh](https://www.statmuse.com/nhl/ask/penguins-blocks-per-game). That is three clubs, not the league.
- **Goals by defensemen:** [StatMuse](https://www.statmuse.com/nhl/ask/nhl-defensemen-stats-2025) lists 1,138 goals in 15,884 games by defensemen. That is about six for each club and game of one season. Divided by 1,312 games with 6.02 goals it gives 14.4%. No second source was found.

## Movement and tactics since 0.17.0 (J22)

**Totals did not move.** Sixteen seasons each, seeds not used to tune (`node scripts/seasonlab.mjs 16 --times=1 --from=600`, also with `--local`):

| | Invented, 3,458 games | Real lineups, 3,443 games | Goal |
| --- | --- | --- | --- |
| Goals | 5.98 | 6.05 | 5.9 to 6.2 |
| Shots | 56.7 | 57.0 | 54 to 58 |
| Save percentage | .8975 | .8969 | .897 to .903 |
| Power-play success | 21.3% | 21.9% | 20.5 to 22.5% |
| Goals by defensemen | 13.8% | 14.5% | 13 to 16% |

After these runs only the Wedge penalty kill was made stronger.

**Movement**, 30 games (`scripts/motionlab.mjs 30`) and 40 games (`scripts/shapelab.mjs 40`):

| | 0.16.0 | 0.17.0 |
| --- | --- | --- |
| Frames with a skater and two teammates within 9 feet | 14.7% | 7.8% |
| Frames where the drawn discs overlap | 52.1% | 29.2% |
| Two-second windows with a turn back | 12.6% | 12.2% |
| The same with one carrier in one zone | 1.2% | 1.4% |
| Own zone: someone in the slot | 65.3% | 70.1% |
| Own zone: someone at the net front | 64.2% | 61.7% |
| Own zone: an opponent free in the slot | 10.0% | 13.3% |
| Entry from behind: a skater already in the zone | 6.5% | 9.8% |

- **Turning back stays near 12%.** The goal of 6% was our own. Almost every turn follows a new carrier, a new zone or a lost puck. In 48 settings none went below 11%, and the lowest ones left the net front and the slot open. The better measure is a turn without such a reason, and that stays under 2%.
- **What got a little worse:** the last three rows. Skaters who keep their distance and turn less abruptly arrive a moment later.
- A game takes about 20% longer to play, 85 ms instead of 70 on the same computer.

**Tactics.** `docs/validation/effects-0.17.0.json` has every choice, 400 pairs of games each. `effects-0.17.0-at-20.json` and `effects-0.17.0-at-40.json` have a change made after one or two periods, 500 pairs each. Per game for the club that changes, against the default:

| Choice | Gives | Costs |
| --- | --- | --- |
| 2-1-2 | 3 hits, 0.7 pucks won deep, 1 takeaway | 1.8 more shots against, 0.2 more expected goals against |
| 1-1-3 | 0.8 fewer shots against, 0.8 takeaways in the neutral zone | 1 shot, 0.15 expected goals |
| Aggressive gap | 0.8 takeaways, 3 fewer dump-ins against | 1.6 more carried entries against |
| Man-to-man | 1.2 takeaways | 1.8 blocks, 0.9 more shots against |
| Collapse | 1.6 blocks, 1 shot fewer against | 2 entries |
| Shoot on sight | 3 shots | Each worth less, 0.3 minutes in the zone |
| Umbrella | 2.7 more shots from far out on the power play | Quality |
| Overload power play | 0.2 good chances | Passes easier to read |
| Wedge penalty kill | 0.5 fewer shots against while short (900 pairs, too small to show in 400) | Shots from the point are easier to get |

- **The unchanged side is played six times.** Before, every case was compared with the same games, so their luck appeared in all of them.
- **Lines:** a tired first line costs about 0.16 expected goals and allows 0.19 more. A defenseman at center and a center on defense cost about a shot each way. A fourth line sent against their first line gives that line 0.06 expected goals, and a first line takes 0.05 away (900 pairs).
- The other bench reacts by itself (`adapts`), with choices every coach has and no bonus.

## Game totals up to 0.7.0

The older record, against NHL 27 only.

Live engine 0.7.0, 1,968 games (`validation/engine-0.7.0.json`), against 265 games simulated by NHL 27 in test saves (`validation/nhl27-targets.json`, own measurements, standard error about 0.14 goals). Real NHL seasons were not used as a source, and that comparison is still to do.

| | 0.6.0 | 0.7.0 | Target | |
| --- | --- | --- | --- | --- |
| Goals | 5.94 | 6.04 | 6.03 | close |
| Shots | 66.9 | 66.7 | 66.5 | close |
| Save percentage | .916 | .913 | .911 | close |
| Power plays, success | 5.6, 18.7% | 5.6, 19.3% | 5.4, 18.9% | close |
| Hits, blocks | 38.6, 20.1 | 38.6, 20.2 | 37.7, 19.9 | close |
| Past 60 minutes | 18.5% | 17.5% | 18.1% | close |
| Home wins | 52.1% | 51.1% | 49.4% | the target is from a small sample |
| Faceoffs | 67 | 67 | 86 | still too few |
| Assists per goal | 1.58 | 1.61 | 1.77 | **too few** |
| Points by defensemen | 26.8% | 26.6% | 25.2% | close |
| One-goal games | 38.5% | 40.7% | 47.5% | closer, still too few |
| Shorthanded goals | 0.25 | 0.26 | 0.13 | **too many** |

**What changed in 0.7.0.** Pulling the goalie did not help before: six skaters scored about as much as five, and the other club shot at the empty net from anywhere. Now six skaters use the space of a power play, and nobody shoots at an empty net from the far half. Finishing went up slightly to keep goals at the target.

`node scripts/extralab.mjs 820` empties the net for two minutes, six times a game. Goals per 60 minutes of that, with one standard error:

| Who comes on | Scored | Allowed |
| --- | --- | --- |
| The six best attackers | 4.0 ± 0.2 | 17.9 ± 0.3 |
| No unit: one more skater next to whoever is out | 4.3 ± 0.2 | 17.9 ± 0.3 |
| The six weakest attackers | 3.4 ± 0.1 | 19.8 ± 0.4 |

A poor unit costs goals. The best one is no better than letting the bench decide, because it gets tired. How much an empty net should be worth was not measured on NHL 27, so these levels are a design choice.

**What changed in 0.6.0.** Defensemen get fewer passes in the attacking zone and shoot more of those they get, and fewer point shots are tipped. Goalies hold more pucks and more go out of play or stick on the boards, which gives 9 more faceoffs a game.

- **Faceoffs stop at 67 on purpose.** Each one is a whistle, and a watched game with 86 would stand still more often.
- **Assists stop at 1.58.** 1.65 was reached by letting a club keep its assists after the other one had the puck for four seconds. That is not hockey's rule, so it was dropped.

## Lineup ratings (BL-001, met in 0.2.0)

Four leagues of 32 clubs over 31 seasons (`node scripts/leaguelab.mjs 4 31 --from=600 --limit=1700`, stand-in engine, `validation/lines-0.2.0.json`):

| | 2026 | 2032 | 2036 | 2042 | 2048 | 2056 | Target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| First line | 88.5 | 88.6 | 88.4 | 88.3 | 88.7 | 88.3 | 88 or more |
| Second line | 83.9 | 84.5 | 83.9 | 83.7 | 83.6 | 83.5 | about 84 |
| Third line | 80.1 | 81.6 | 81.1 | 80.8 | 80.7 | 80.4 | about 80 |
| Fourth line | 77.3 | 79.2 | 79.1 | 77.9 | 78.1 | 78.3 | about 77 |
| First pair | 87.2 | 87.2 | 87.0 | 86.6 | 86.8 | 86.5 | none set |
| Second pair | 83.0 | 83.4 | 82.8 | 82.6 | 82.4 | 82.5 | none set |
| Third pair | 78.9 | 79.8 | 79.5 | 78.9 | 78.5 | 78.7 | none set |
| Starter | 87.4 | 87.5 | 88.1 | 87.8 | 87.0 | 86.8 | none set |
| Backup | 81.6 | 83.0 | 83.7 | 82.4 | 82.1 | 82.2 | none set |
| Players rated 90+ | 53 | 56 | 58 | 68 | 67 | 71 | level |

**How.** A rating and what it is worth are now two things. `src/renderer/engine/curve.mts` turns one into the other. Ratings are spread like those of NHL 27, and the engine, salaries, trades and growth read the quality behind them. That is why the lines could move apart without more goals or higher pay.

- **Games.** Engine 0.5.0 on the new ratings played the same 120 games as 0.4.0 on the old ones, to the last statistic.
- **Depth.** Fourth lines used to climb 2.4 points in 30 seasons, because drafts brought more regulars than a new league has. Classes now have more at the top and less behind it, late bloomers start lower, and there are more defensemen and goalies in a class. `scripts/supplylab.mjs` shows the supply in ten seconds.

Averages of 2047 to 2056:

| | 0.1.2 | 0.2.0 |
| --- | --- | --- |
| Players rated 80+ without a club at the start of a season | 9.8 | 0.2 |
| Payroll, share of the cap | 98.4% | 94.2% |
| Buyouts, share of the cap | 4.8% | 1.3% |
| Roster places held by players under 22 (NHL 27 4%) | 2.8% | 4.8% |
| Roster places held by picks from round 3 or later (NHL 27 about 30%) | 28.2% | 15.8% |
| Trades a season | 70 | 75 |
| Points of the top scorer | 117 | 129 |

The first row compares different things in part, because 80 is a lower level on the new scale. It is still lower.

**What is not ideal.** Players rated 90 or more grow from 53 to about 70 by 2042 and then stay there. A setting with fewer of them (53 to 64) was measured too, and its first and second lines fell to 87.4 and 82.7. Later picks fill fewer places than before. That is planned for 0.2.2. The fourth line settles about a point above its target.

Careers from before 0.2.0 are converted once when they are opened. Their players keep their place and their pay.

> The two sections below describe the scale used until 0.1.3.

## Fewer stars over the years (0.1.1, fixed in 0.1.2)

**What happens.** Four leagues of 32 clubs, 31 seasons each, with the score-only stand-in (`node scripts/leaguelab.mjs 4 31 --from=600 --limit=1500`):

| | 2026 | 2032 | 2036 | 2042 | 2048 | 2056 |
| --- | --- | --- | --- | --- | --- | --- |
| Players rated 90+ | 24 | 28 | 24 | 19 | 14 | 14 |
| of those, from the first league | 24 | 28 | 21 | 2 | 0 | 0 |
| of those, drafted | 0 | 0 | 3 | 17 | 14 | 14 |
| First line | 86.1 | 86.2 | 85.8 | 85.2 | 85.0 | 85.0 |
| Second line | 80.2 | 81.5 | 81.5 | 81.6 | 81.3 | 81.4 |
| Third line | 77.5 | 79.0 | 79.3 | 79.8 | 79.8 | 79.4 |
| Fourth line | 75.8 | 77.5 | 77.6 | 78.3 | 78.1 | 78.1 |

Almost none of them retire at 90 or above. They age below it, and too few follow: 2.1 players of a draft class ever reach 90. The lines also move closer together, because depth improves while the top falls. Any new targets for BL-001 have to hold after 30 seasons, not only on the first day.

**Why.** A new league is made with more stars than the draft can replace.

| | Seed 1 | Seed 101 |
| --- | --- | --- |
| Players of a new league who are or can become 90+ | 40 | 40 |
| Players of one draft class with a ceiling of 90+, at 18 | 1.5 | 1.3 |
| The same at 25 | 3.4 | 2.9 |
| Players of one class who ever reach 90 | 2.3 | 2.1 |
| Seasons each of them stays there | 7.0 | 7.1 |
| Stars the draft can keep up in the long run | **16** | **15** |

The first group holds the number up until about 2034, then ages out by 2044.

**What limits the draft.** `node scripts/starlab.mjs` follows 150 draft classes for each seed through the real growth rules and takes one effect away at a time. Stars in the long run:

| Trial | Seed 1 | Seed 101 |
| --- | --- | --- |
| As it is | 16 | 15 |
| Ceilings are not lowered each year until 24 | 40 | 39 |
| Nobody fades with age | 25 | 23 |
| Ceilings of the class 1 point higher | 21 | 21 |
| 2 points higher | 28 | 27 |
| 3 points higher | 39 | 38 |

`reconsider` in `growth.mts` lowers the ceiling of every player up to 24 by 0.55 a year on average. Seven reviews from 18 on take almost 4 points off, and `makeClass` in `create.mts` starts too low to allow for that. Ageing matters less, and a career of seven seasons at the top is reasonable.

**What this means for 0.1.2.** Ceilings of draft classes about 1.5 to 2 points higher, or a smaller yearly loss, should hold the number near 25. The lift also makes ordinary players better, so the average overall, payroll and clubs' young players must be checked with it.

**Limits.** The small lab leaves out ice time, recent play, morale and retirement. Files: `docs/validation/starlab-0.1.1-seed1.json`, `docs/validation/starlab-0.1.1-seed101.json` and `docs/validation/stars-0.1.1.json`.

## Stars stay level since 0.1.2

`makeClass` in `create.mts` now gives the first picks of a class higher ceilings, and the curve falls faster behind them: `67.5 + 22 * exp(-4.4 * rank / deep)` instead of `67.5 + 18 * exp(-3.2 * rank / deep)`. The yearly review was left alone. A flat lift of 2 points did the same for stars but made about 17 more regulars (76 or better) per class.

The same four leagues as above, before and after:

| | 2026 | 2032 | 2036 | 2042 | 2048 | 2056 |
| --- | --- | --- | --- | --- | --- | --- |
| Players rated 90+, before | 24 | 28 | 24 | 19 | 14 | 14 |
| **Players rated 90+, now** | 24 | 31 | 28 | 23 | 22 | 25 |
| First line, before | 86.1 | 86.2 | 85.8 | 85.2 | 85.0 | 85.0 |
| First line, now | 86.1 | 86.3 | 85.9 | 85.8 | 86.0 | 86.4 |
| Second line, now | 80.2 | 81.5 | 81.8 | 81.8 | 81.9 | 82.0 |
| Third line, now | 77.5 | 79.1 | 79.4 | 79.7 | 80.0 | 79.8 |
| Fourth line, now | 75.8 | 77.4 | 77.9 | 78.1 | 78.0 | 78.2 |

Averages of 2047 to 2056:

| | Before | Now |
| --- | --- | --- |
| Players rated 85+ | 86 | 118 |
| Average overall | 80.2 | 80.5 |
| Best goalie of each club | 82.7 | 83.9 |
| Payroll, share of the cap | 0.968 | 0.984 |
| Roster places held by players under 22 | 1.3% | 2.8% |
| Players rated 80+ without a club at the start of a season | 1.4 | 9.8 |

**The last row is a side effect.** More good players share the same cap, clubs spend 98% of it, and a full club does not move an average player out to sign a much better one. More than half of the number comes from the lab itself: nobody runs the user's club there, so its whole payroll is missing from free agency. In three leagues continued from 2049 to 2052 with that seat moving from club to club, about 5 stay unsigned instead of about 12. Two remedies were tried and dropped. Prices that fall further in autumn did not help. Letting clubs buy a player out for a much better one gave 4 instead of 5 and raised buyouts to 7.6% of the cap. It belongs to 0.2.1, where clubs learn to judge value.

**Limits.** The stand-in engine played these leagues, not the live engine. A running career gets the new curve with its next draft class, so its stars recover over about ten seasons. File: `docs/validation/stars-0.1.2.json`.

## Over the years

See [TESTING](TESTING.md) for long careers and [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md) for contracts, ages and draft results.

## How to measure again

`node scripts/seasonlab.mjs` for goals, shots and saves over seasons, `node scripts/tunelab.mjs` for the other totals. Save the output in `docs/validation` with its seed and version. One game's goals vary by about 2.3 for each club, so 400 games still leave a margin of about 0.23.
