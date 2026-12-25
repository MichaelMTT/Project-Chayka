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

## Fewer stars over the years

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

**Limits.** The small lab leaves out ice time, form, morale and retirement. Files: `docs/validation/starlab-0.1.1-seed1.json`, `docs/validation/starlab-0.1.1-seed101.json` and `docs/validation/stars-0.1.1.json`.

## Over the years

See [TESTING](TESTING.md) for long careers and [LEAGUE_BEHAVIOUR](LEAGUE_BEHAVIOUR.md) for contracts, ages and draft results.

## How to measure again

`node scripts/tunelab.mjs` for match totals. Save the output in `docs/validation` with its seed and version. One game's goals vary by about 2.3 for each club, so 400 games still leave a margin of about 0.23.
