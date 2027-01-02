# Shootout trial: rules and gates, fixed before any new engine code

Base: d23113bc, candidate 0.36.0-lab.draw204-9c1b65ecd851b8d9. Generated clubs only. Written
after `scripts/shootout238/reproduce.mjs` ran on that candidate and before the trial engine existed.

## What the current candidate does

`attempt()` draws the goal on the release tick, picks the target from that answer and reports every
other attempt as `saved`. 158 of 158 attempts were decided at release. Changing any of 16 private
skills to 25 or 75, or standing both keepers 30 ft outside the net, changed 0 of 24 shootouts.

## Rules used

media.nhl.com and nhl.com are blocked from this container. The text below came through web search
excerpts of the 2026-27 rulebook PDF, an NHL.com article quoting Rule 84.4 and secondary sites.
Codex must check the clauses marked (S) against the PDF.

- Three attempts a side, alternating, ended early once decided, then sudden death (PDF excerpt).
- The home club chooses to shoot first or second (S, and the 2025-26 reading noted on #238).
- Nobody shoots twice until everyone eligible has (NHL.com quote). With unequal pools both clubs may
  start again once the shorter pool is used up (S).
- Out: a ten-minute misconduct being served, game misconduct, match penalty (NHL.com quote). An
  ordinary minor does not exclude (S). The engine has no separate ten-minute misconduct: `ejected`
  covers every misconduct it can give.
- The goalie stays in until the puck is touched, one shot, no rebound goals (S).
- The winner gets one team goal. No skater or goalie statistics.

## Model

One block of random numbers is drawn for each attempt before it starts, always the same count, so
paired arms share them. Order: move and release point, skating, spot chosen from the opening the
shooter sees, aiming error, flight, keeper's answer, result. Wide, high and iron come from where the
shot crosses the goal line and do not depend on the keeper. A stop comes from the candidate's own
`plane()`, `tend()`, `observe238()` and `delay()`. No scoring probability and no bonus.

Shooter aim reads the same composite as an ordinary shot, `shooting + 5 * accuracy`, scaling the
error by 1% a point. Broad `goaltending` is read once, on the tracking scale (25 points = one
unit, total limited to one). Everything else is a private skill through the code play already uses.

**One number may be tuned:** the angular spread of an average shot, from 2.0, 2.5, 3.0, 3.5 or 4.0
degrees, on seeds 9520001 to 9520016. Choose the value with goals per attempt nearest 0.325 among
those inside the gates. If none passes, park the trial.

## Gates, held-out seeds 9530001 to 9530064, four games each, both orders, run once

1. Goals per attempt 0.28 to 0.37. Published aggregates are 32 to 33% (2005-2011, and 32.1% since 2005).
2. Misses per attempt 0.10 to 0.30. No published split was found: a plausibility band, not a fit.
3. Saves per on-net attempt 0.50 to 0.70. Mostly implied by the first two.
4. First shooter wins 45 to 55%, and home wins 45 to 55%, over both orders.
5. Grades 30 against 70 for one club, paired: more goals for shooters with better accuracy, fewer
   against keepers with better tracking, positioning, lateral speed, and saves (glove, blocker, low
   together). The 95% interval, resampled by league seed, excludes zero. Same for broad shooting and
   goaltending at 60 against 90.
6. No single change in 5 moves goals per attempt by more than 0.15.
7. Skating and puck control must change paths and some results. Direction is reported, not gated.

Exact gates, no tolerance: games without a shootout match draw204 apart from the version, games with
one match it up to the shootout and in all player statistics. Early finish checked against brute
force for both orders. Misses unchanged by any keeper change. Watched, instant, worker and archived
games agree. Old engines and the default unchanged.

A failed gate parks the trial. The held-out seeds are not reused to tune.
