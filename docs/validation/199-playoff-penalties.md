# Playoff penalties (#199) · baseline at 89d9c72

**Keep live 0.17.0 unchanged.** The engine produced fewer power plays and minor calls than the recent postseason comparison. More time on ice explained the extra calls per playoff game in this controlled sample. Record the tester's game seed, period, score, infraction and whether the same call appears twice on screen before tuning a whistle.

## NHL team reports

Each cell gives regular season / playoffs, **both clubs combined**. The season and PO links open the two official penalty reports. [Power play](https://www.nhl.com/stats/teams?report=powerplay) uses the same years and game types. [Raw sums](199-nhl.csv) retain separate bench minors, match penalties, misconducts and game misconducts. The ratio divides playoff calls/60 by regular calls/60.

| Season | Games | Minutes ≈ | Calls/game | Calls/60 | Minors incl. bench/60 | Majors/60 | Misconducts incl. game/60 | PIM/60 | PPO/60 | PP % | Ratio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [2014–15](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20142015&seasonTo=20142015&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20142015&seasonTo=20142015&gameType=3) | 1230 / 89 | 74998 / 5590 | 7.99 / 7.89 | 7.86 / 7.53 | 7.05 / 6.89 | 0.65 / 0.19 | 0.15 / 0.45 | 19.06 / 19.34 | 6.02 / 5.58 | 18.65 / 18.85 | 0.96 |
| [2015–16](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20152016&seasonTo=20152016&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20152016&seasonTo=20152016&gameType=3) | 1230 / 91 | 74759 / 5687 | 8.04 / 8.69 | 7.94 / 8.35 | 7.16 / 7.81 | 0.59 / 0.20 | 0.17 / 0.34 | 19.20 / 20.27 | 6.14 / 6.29 | 18.65 / 19.30 | 1.05 |
| [2016–17](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20162017&seasonTo=20162017&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20162017&seasonTo=20162017&gameType=3) | 1230 / 87 | 74716 / 5535 | 7.66 / 8.69 | 7.56 / 8.20 | 6.81 / 7.45 | 0.62 / 0.33 | 0.13 / 0.41 | 18.18 / 20.88 | 5.90 / 5.90 | 19.12 / 16.91 | 1.08 |
| [2017–18](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20172018&seasonTo=20172018&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20172018&seasonTo=20172018&gameType=3) | 1271 / 84 | 77221 / 5203 | 7.39 / 8.79 | 7.29 / 8.51 | 6.71 / 7.91 | 0.45 / 0.23 | 0.12 / 0.37 | 17.07 / 20.69 | 6.01 / 6.26 | 20.17 / 22.84 | 1.17 |
| [2018–19](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20182019&seasonTo=20182019&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20182019&seasonTo=20182019&gameType=3) | 1271 / 87 | 77100 / 5425 | 7.07 / 7.70 | 7.00 / 7.41 | 6.48 / 7.06 | 0.37 / 0.10 | 0.14 / 0.24 | 16.40 / 17.38 | 5.77 / 6.08 | 19.78 / 19.82 | 1.06 |
| [2019–20](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20192020&seasonTo=20192020&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20192020&seasonTo=20192020&gameType=3) | 1082 / 130 | 65718 / 8214 | 7.17 / 8.73 | 7.08 / 8.29 | 6.57 / 7.77 | 0.37 / 0.26 | 0.15 / 0.25 | 16.62 / 19.59 | 5.88 / 6.68 | 20.03 / 18.38 | 1.17 |
| [2020–21](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20202021&seasonTo=20202021&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20202021&seasonTo=20202021&gameType=3) | 868 / 84 | 52720 / 5318 | 6.89 / 7.61 | 6.81 / 7.21 | 6.23 / 6.72 | 0.46 / 0.20 | 0.12 / 0.26 | 16.10 / 17.44 | 5.71 / 5.20 | 19.78 / 22.34 | 1.06 |
| [2021–22](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20212022&seasonTo=20212022&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20212022&seasonTo=20212022&gameType=3) | 1312 / 89 | 79639 / 5476 | 7.36 / 9.38 | 7.28 / 9.15 | 6.60 / 8.57 | 0.51 / 0.23 | 0.15 / 0.35 | 17.51 / 22.12 | 5.71 / 6.60 | 20.61 / 21.10 | 1.26 |
| [2022–23](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20222023&seasonTo=20222023&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20222023&seasonTo=20222023&gameType=3) | 1312 / 88 | 79677 / 5558 | 7.63 / 9.08 | 7.54 / 8.63 | 6.85 / 7.27 | 0.52 / 0.32 | 0.17 / 1.03 | 18.21 / 26.68 | 6.07 / 5.85 | 21.31 / 23.99 | 1.14 |
| [2023–24](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20232024&seasonTo=20232024&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20232024&seasonTo=20232024&gameType=3) | 1312 / 88 | 79575 / 5447 | 7.59 / 7.86 | 7.51 / 7.62 | 6.79 / 7.08 | 0.49 / 0.10 | 0.21 / 0.44 | 18.47 / 19.27 | 5.97 / 5.66 | 20.97 / 20.62 | 1.02 |
| [2024–25](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20242025&seasonTo=20242025&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20242025&seasonTo=20242025&gameType=3) | 1312 / 86 | 79553 / 5432 | 6.84 / 8.70 | 6.77 / 8.26 | 6.18 / 7.51 | 0.46 / 0.11 | 0.12 / 0.64 | 16.19 / 22.22 | 5.36 / 5.85 | 21.64 / 23.40 | 1.22 |
| [2025–26](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20252026&seasonTo=20252026&gameType=2) [PO](https://www.nhl.com/stats/teams?report=penalties&seasonFrom=20252026&seasonTo=20252026&gameType=3) | 1312 / 82 | 79817 / 5203 | 7.36 / 9.74 | 7.26 / 9.21 | 6.58 / 8.62 | 0.48 / 0.13 | 0.20 / 0.46 | 17.74 / 22.70 | 5.68 / 6.40 | 21.11 / 19.64 | 1.27 |

Reproduce with PowerShell 7, `./scripts/nhl199.ps1`. It reads the public NHL Stats team penalties and powerplay endpoints, gameTypeId 2 and 3. The script checks team counts and games, and reconciles all six penalty categories. Team seconds are estimated by rounding 3,600 × penalties / published penaltiesTakenPer60 for each club. The source rate has six decimal places. Sum seconds, then divide by 120 to get game minutes. Sum team games and halve to get games. Multiply each count by 7,200 / summed team seconds for rates. PP % is 100 × summed power-play goals / summed opportunities. A coincidental fight adds two majors but usually no power play. Misconducts inflate minutes independently of PPO.

The 2019–20 postseason includes 24 clubs and the 2020–21 regular schedule was shortened. The field expanded from 30 to 32 clubs. Avoid treating these seasons as one unchanging era. Regular overtime switched to three skaters in 2015–16, while postseason overtime continues until a goal. Individual postseason samples are small. In 2022–23 alone there were 90 misconducts plus five game misconducts, inflating PIM. The [NHL's historical analysis, page 6](https://media.nhl.com/site/vasset/public/attachments/2023/04/16964/Cup_Questions_2023_Final_.pdf#page=6) also distinguishes opportunities per hour from a count per game.

## Live-engine baseline

Run `node scripts/penalty199.mjs 1312 6`. [Recorded totals](199-sim.json) use tenths of playing seconds (`ticks`). The benchmark uses the same franchise setup and registered engine as the game. Generated league seed 5001, simlab schedule indices 0–1311, first match seed 1724603660. Each setup runs twice, changing the playoff flag only. The first pair also runs again for exact report equality. Existing simlab checks validate each result. This isolates rules on opening lineups. It does not simulate injuries, progression or selection of actual playoff teams over a career.

The clock counts regulation and elapsed overtime. Shootouts add no time or goals. Regulation penalty events matched exactly across all 1,312 pairs. Each side had 268 games beyond regulation and 54 playoff games reached multiple overtimes. The extra 196 calls (8,484 versus 8,288) were entirely in overtime (307 versus 111). OT alone yielded 5.44 playoff versus 6.77 regular calls/60 in very different skating formats.

| Combined quantity | Live regular | Live playoffs | NHL regular 2021–22 to 2025–26 | NHL playoffs, same years |
| --- | ---: | ---: | ---: | ---: |
| Games | 1,312 | 1,312 | 6,560 | 433 |
| Game minutes | 79,704 | 82,108 | 398,262 | 27,117 |
| Penalty events/game | 6.32 | 6.47 | 7.36 | 8.94 |
| Penalty events/60 | 6.24 | 6.20 | 7.27 | 8.57 |
| Minors/60 | 6.06 | 6.02 | 6.60 | 7.80 |
| Majors/60 | 0.181 | 0.179 | 0.490 | 0.179 |
| Fighting majors/60 | 0.143 | 0.139 | unavailable | unavailable for full window |
| PIM/60 | 13.56 | 13.49 | 17.62 | 22.61 |
| PPO/60 | 5.40 | 5.38 | 5.76 | 6.07 |
| PP % / complement % | 22.26 / 77.74 | 22.33 / 77.67 | 21.12 / 78.88 | 21.73 / 78.27 |
| Goals/60 | 5.39 | 5.33 | — | — |
| Shots/60 | 53.65 | 53.05 | — | — |
| Hits/60 | 34.30 | 34.35 | — | — |

The engine logs a four-minute double minor as one event. Counting both halves gives 6.13 and 6.10 minor units/60. It embeds 51 and 55 ten-minute ejections in major events. The script reconciles these minutes with PIM. NHL totals separately count misconducts. Direct comparisons of total events therefore have a definition gap. The engine's 7,173 and 7,359 chances count increases in skater advantage. PP complement is a sanity check, not an independent measure of penalty kills. Scoring and hit rates are internal controls. No era-specific scoring fit is claimed.

## Fighting and next checks

Run `./scripts/majors199.ps1` to follow the [2026 bracket](https://api-web.nhle.com/v1/playoff-bracket/2026) and read 82 official Gamecenter summaries, e.g. [2025030112](https://api-web.nhle.com/v1/gamecenter/2025030112/landing). All [11 majors](199-majors.csv) reconcile with the team report. Eight fighting assessments in four games (four fights) give 0.092 fighting majors/60. Cross-checking, slashing and interference account for the other three (0.035/60). Live playoff non-fighting majors were 0.040/60. Live fighting was higher than that single NHL postseason, but four fights are a weak basis for tuning. At the live rate we would expect about six fights over those NHL minutes. The team reports do not split fighting, so the regular-season fighting comparison and prior postseason splits remain open.

1. Use the last five seasons as a modern comparison, with playoff PPO/60 spanning 5.66–6.60, minors/60 7.08–8.62 and majors/60 0.10–0.32. These observed ranges are reference points, not hard limits. Live PP opportunities and minors are already below the ranges. Avoid a generic reduction. Check whether low regular-season majors account for the missing playoff decline. Keep playoff intensity independent from call frequency.
2. For #164 extend the report across generated and supplied rosters with multiple league seeds, actual postseason entrants and regular-season controls. Separate late close games, clustered calls, 5-on-5 time and overtime. Collect additional NHL Gamecenter seasons before isolating fights. Only test a narrower fight-initiation adjustment if excess persists across those samples. Preserve mandatory calls, dangerous-hit sanctions and coincidental-penalty handling.
3. For #169 replay the tester's sequence in live coaching, unattended and recorded modes. Match event IDs, player minutes, whistles and advantage transitions. Electron smoke exercised a career, simulation, save and reload. It did not replay the reported playoff sequence. The original recording was unavailable.
4. Any behavioral experiment must freeze the released engine first, register a new version, keep old setup defaults and preserve historical replays. Compare paired seeds, goals, shots, power plays, penalty killing and overtime alongside category rates. No engine, save or replay format changes in this checkpoint.
