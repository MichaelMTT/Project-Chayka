# Shootout trial: parked

Base d23113bc, 0.36.0-lab.draw204-9c1b65ecd851b8d9. The [protocol](238-shootout-protocol.md) was
committed in f60fb8b, before the trial engine was written. Generated clubs only. Nothing under `src`,
`candidates` or `tests` changed, and the game cannot select the trial.

## Findings, most important first

**1. draw204 ignores the broad goaltending rating in open play.** With both keepers at 55 and then at
95, 16 of 16 games were identical before any shootout (87 goals each way). Stock 0.35.0 changed in 16 of
16 (135 and 103 goals). Measured without private grades. `linkedSkills` gives real players
`legacy-prior` grades, which `compile()` turns into no adjustment, and `profile()` does not read the
rating either, so by reading the code a linked career has the same gap. Outside this task and not
changed. It should be settled before draw204 is considered for activation.
`node scripts/shootout238/goaltending.mjs`

**2. The shootout defect is confirmed in draw204.** 158 of 158 results were drawn on the release tick,
before the target. All non-goals were called saves. 16 private skills at 25 or 75, or keepers 30 ft
outside the net, changed none of 24 shootouts. Broad shooting and goaltending changed 7 and 4.
`node scripts/shootout238/reproduce.mjs`

**3. The causal trial works mechanically but fails its balance gates.** No allowed spread passed on
the development seeds (1,024 shootouts each):

| Spread | Goals per attempt | Misses per attempt | Saves per on-net attempt |
| --- | --- | --- | --- |
| Gate | 0.28 to 0.37 | 0.10 to 0.30 | 0.50 to 0.70 |
| 2.0 degrees | 0.549 | 0.239 | 0.278 |
| 2.5 | 0.454 | 0.328 | 0.324 |
| 3.0 | 0.393 | 0.390 | 0.356 |
| 3.5 | 0.338 | 0.440 | 0.397 |
| 4.0 | 0.295 | 0.479 | 0.435 |

At 3.5 degrees, where goals look right, paired changes (512 pairs, 30 against 70, broad ratings 60
against 90) show the same problem. Full numbers are in `238-shootout-pairs.json`.

| Changed for one club | Goals per attempt | 95% interval | Results changed | Gate |
| --- | --- | --- | --- | --- |
| Shooter accuracy | +0.011 | 0.002 to 0.020 | 81 | pass |
| Broad shooting | +0.050 | 0.031 to 0.069 | 332 | pass |
| Puck control | +0.017 | 0.011 to 0.024 | 45 | pass |
| Skating | +0.007 | -0.001 to 0.014 | 81 | pass, direction not gated |
| Shot power | +0.007 | 0.003 to 0.012 | 32 | pass, direction not gated |
| Keeper tracking | -0.155 | -0.176 to -0.134 | 219 | fail, over 0.15 |
| Keeper glove, blocker, low | -0.163 | -0.186 to -0.137 | 226 | fail, over 0.15 |
| Keeper positioning | 0.000 | -0.006 to 0.007 | 16 | fail, no effect |
| Keeper lateral speed | -0.002 | -0.005 to 0.000 | 3 | fail, no clear effect |
| Broad goaltending | -0.106 | -0.120 to -0.091 | 153 | pass |

Order is neutral: the first shooter won 49.6% and the home club 50.4%.

**Why it fails.** The keeper's save geometry came from open play, where the aiming error is so wide
that shots land almost anywhere in the net. Against targets spread over the net he stops 86% of
shots and 75% of dekes. Against a spot chosen on purpose he stops 51% and 12%. Put exactly on his
angle he still stops only 71% and 54%. The samples for chosen spots are small, 70 and 50 releases. On
dekes he trails his angle by a foot. More aiming error hides this only by sending too many attempts wide.
`node scripts/shootout238/diagnose.mjs`

The held-out seeds 9530001 to 9530064 were not played, so they remain usable.

## What did pass

`node --test scripts/shootout238/*.test.mjs`, 8 of 8:

- Early finish and sudden death against brute force, 4,096 sequences for each order, and the away-first trap from #238.
- Alternation, rotation, equal and shorter lists, injured and ejected players out, a minor not excluding anyone.
- Aim settled before the result. A miss stays a miss whether the keeper stops everything or nothing.
- Games without a shootout are identical to draw204. Three games that reached one by themselves match up to it, and in every player statistic. The winner gets one team goal.
- Instant, watched, worker thread and packed archive agree for both orders. Changing the stored order is refused.
- The app's own worker and archive replay a draw204 shootout, and refuse the trial's version.

`npm run check` passed. `npm run test:js` passed 1,748 of 1,748, including the older recordings.

## Rules

The rulebook PDF and other rule sites are blocked here. Excerpts came through web search of the
[2026-27 rulebook](https://media.nhl.com/site/asset/public/ext/2026-27/2026-27Rules.pdf) and an
[NHL.com article quoting Rule 84.4](https://www.nhl.com/kraken/news/nhl-overtime-shootouts-row-310366008).
Still to be read in the PDF itself: the home club's choice, reuse with unequal lists, ordinary minors,
goalie replacement and the exact rebound exception. Sources disagree on unequal lists: one restarts both
clubs when the shorter list is used up, as #238 says and the trial does, another is less clear.
The goal band rests on published rates of [32 to 33%](https://www.statsportsconsulting.com/2010/12/21/nhl-shootout-as-crapshoot/),
mostly 2005 to 2011. No source for the share of misses was found, so gates 2 and 3 are plausibility limits.

## Not verified

- The packaged Windows app, or any Electron window. `npm run smoke` was not run, since no app file changed.
- The trial inside the app's worker or a career. It is unregistered on purpose and ran in its own worker thread.
- Real rosters and linked grades. Goalie injury during a shootout and a ten-minute misconduct, which the engine does not model.
- How the match page shows a miss. It has no separate mark for one today.

## Next, as a new protocol

1. Decide finding 1 first, because any keeper model for shootouts depends on it.
2. Model the keeper on a lone attack: how far he comes out and how he follows a move across. He now uses
   the open-play depth of at most 5.2 ft. Validate saves against aimed targets, not random ones. This is a hypothesis, not tested.
3. Keep the order, accounting and replay parts, and the eight tests. Then fix new gates and use the untouched seeds.

## Run it

    node scripts/shootout238/build.mjs
    node --test scripts/shootout238/*.test.mjs
    node scripts/shootout238/study.mjs tune
    node scripts/shootout238/study.mjs pairs
