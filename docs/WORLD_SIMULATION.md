# World simulation

The hockey world around the main league. Rules: `src/renderer/sim/franchise/world.mts`. Leagues and clubs, all invented: `worldClubs.mts`.

| League           | Detail                                                      | Since |
| ---------------- | ----------------------------------------------------------- | ----- |
| Main league      | Every game on the live engine                               | 0.1   |
| Affiliates       | Every game on the live engine, no recordings or injuries    | 0.1   |
| World juniors    | Every game on the live engine, with recordings, no injuries | 0.5.1 |
| Prospect leagues | Score, scorers and goalies, worked out from strengths       | 0.5.0 |

## Prospect leagues

Draft prospects, unsigned picks and undrafted players up to 21 play in one of four leagues until they sign. Where a player comes from decides the league, and he stays with one club.

| League                     | Clubs | Games | Players from      |
| -------------------------- | ----- | ----- | ----------------- |
| Northland Junior League    | 20    | 60    | Canada            |
| United College Association | 14    | 36    | United States     |
| Nordic Junior League       | 10    | 44    | Sweden, Finland   |
| Central Junior League      | 8     | 40    | Czechia, Slovakia |

- **Only prospects have names.** Each club fills up with teammates who score goals but are not listed.
- **Points are a clue, not a rating.** Ice time and linemates are drawn once a season. In the test season, quality and points per game of forwards correlated between 0.49 and 0.82 by league.
- **The main league is not affected.** These games draw from their own seed. Playing in them does not change how a player develops.
- **Small.** 20 KB for a season with 32 clubs. Season lines stay with a player until he retires.
- There are no playoffs, trades or injuries in these leagues yet.

`node scripts/worldlab.mjs [clubs]` plays one season and prints scoring, leaders, time and size. The levels are design choices. They were not measured on a real league.

## World juniors

Rules: `cup.mts`. Six nations play from December 26 to January 5: one group, semifinals, a bronze game and a final.

- Teams are the best prospects under 20. Players under contract stay with their clubs. While they are away, their junior and college clubs play without them.
- A nation with too few prospects takes invented players, who are as good as a prospect in the lower third. They belong to nobody and keep no statistics.
- Every game can be watched from League, World juniors. Recordings are kept outside the career file, like those of your own games.
- In 32 test tournaments with 32 clubs, the gold medals went to the United States 15 times, Canada 10, Sweden 5, Finland 1 and Slovakia 1. Czechia won 6 other medals. Games had 6.4 goals.

## Planned

The supplied December roster supports 32 affiliate lineups with real players ([M24 validation](validation/M24.md)). The full affiliate season and development integration are planned under M25. M14 and M15 cover other professional leagues and player movement.
