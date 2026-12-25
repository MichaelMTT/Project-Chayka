---
name: chayka-ai-gm
description: Use when clubs run by the computer trade, sign, extend, buy out, draft or manage depth badly.
---

# Ai gm

- Decisions: `src/renderer/sim/franchise/clubs.mts`. Trades between clubs: `clubsShop`, offers to the user: `incomingOffer`, values: `playerValue` and `pickValue`, all in `market.mts`.
- What a player adds to one club's lineup: `src/renderer/sim/franchise/lift.mts`. Its numbers come from `node scripts/liftlab.mjs`. After changing how clubs judge, let the new way play against the old: `node scripts/clublab.mjs 6 5` (10 minutes). A club in `ratingOnly` judges the old way.
- Clubs do not use goals above replacement to judge players. It was measured to follow the teammates, not the player.
- `project` in `market.mts` makes the other club's recalls and assignments in a trade. A club must never be left without two goalies or over the roster limit.
- Measure before and after: `node scripts/leaguelab.mjs 4 6`. Watch trades, payroll share, best free agent, `moved85`, points spread and different champions.
- Expected ranges are in `docs/LEAGUE_BEHAVIOUR.md`. Do not give clubs information or money the user could not have.
