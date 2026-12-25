---
name: chayka-ai-gm
description: Use when clubs run by the computer trade, sign, extend, buy out, draft or manage depth badly.
---

# Ai gm

- Decisions: `src/renderer/sim/franchise/clubs.mts`. Trades between clubs: `clubsShop`, offers to the user: `incomingOffer`, values: `playerValue` and `pickValue`, all in `market.mts`.
- `project` in `market.mts` makes the other club's recalls and assignments in a trade. A club must never be left without two goalies or over the roster limit.
- Measure before and after: `node scripts/leaguelab.mjs 4 6`. Watch trades, payroll share, best free agent, `moved85`, points spread and different champions.
- Expected ranges are in `docs/LEAGUE_BEHAVIOUR.md`. Do not give clubs information or money the user could not have.
