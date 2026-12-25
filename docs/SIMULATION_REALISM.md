# Simulation realism

How close the game is to its targets, with the file each number comes from. Totals are per game for both clubs unless stated.

## Match totals

Live engine 0.4.0, 1,968 games (`validation/engine-0.4.0.json`), against 265 games simulated by NHL 27 in test saves (`validation/nhl27-targets.json`, own measurements, standard error about 0.14 goals). Real NHL seasons were not used as a source, and that comparison is still to do.

| | Game | Target | |
| --- | --- | --- | --- |
| Goals | 6.16 | 6.03 | close |
| Shots | 66.3 | 66.5 | close |
| Save percentage | .912 | .911 | close |
| Power plays, success | 5.4, 20.0% | 5.4, 18.9% | close |
| Hits, blocks | 36.9, 18.9 | 37.7, 19.9 | close |
| Past 60 minutes | 17.9% | 18.1% | close |
| Home wins | 54.8% | 49.4% | the target is from a small sample |
| Faceoffs | 57 | 86 | **too few** |
| Assists per goal | 1.55 | 1.77 | **too few** |
| Points by defenders | 32.5% | 25.2% | **too many** |
| One-goal games | 39.8% | 47.5% | **too few** |
| Shorthanded goals | 0.24 | 0.13 | **too many** |

## Lineup ratings (BL-001, open)

New leagues, 20 seeds, average overall of each unit:

| | Now | Target |
| --- | --- | --- |
| First line | 86.1 | 88 or more |
| Second line | 80.3 | about 84 |
| Third line | 77.5 | about 80 |
| Fourth line | 75.8 | about 77 |
| Pairs one to three | 84.6, 79.9, 77.0 | none set |
| Starter, backup | 84.7, 79.0 | none set |

The highest rating is 95.5 on average. Each league has about 4 players at 94 or more, 12 at 91 to 93 and 35 at 88 to 90. So depth is right in shape but a step low, and the second line most of all.

**Why it is not fixed yet.** The same scale feeds salaries, trade value, growth, the engine and the import. Raising the second line alone would raise scoring and payrolls. The plan is in the [roadmap](../ROADMAP.md).

## Over the years

See [TESTING](TESTING.md) for long careers and [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md) for contracts, ages and draft results.

## How to measure again

`node scripts/tunelab.mjs` for match totals. Save the output in `docs/validation` with its seed and version. One game's goals vary by about 2.3 for each club, so 400 games still leave a margin of about 0.23.
