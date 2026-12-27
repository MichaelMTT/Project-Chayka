# Sessions from beta.1 to beta.4

What was planned after the examination of 0.5.4-beta.1. M1 to M8, M16 and J1 to J12 are merged. The rest moved to [TEAM_PLAN](../TEAM_PLAN.md).

## What the examination of 0.5.4-beta.1 found

Measured on 2026-12-25. These are the reasons for the order below.

| Area | Finding | Session |
| --- | --- | --- |
| Real players | Each player's attributes lie close together: 2 points around his average, against 4 to 6 for invented players. Defensemen shoot 83, like forwards. Invented ones shoot 73 | M1 |
| Scoring | 6.54 goals a game with real lineups, 6.11 with invented ones, 400 games each. Two more points for goalies gives 6.10. Attributes shaped by position give 6.28 | M1 |
| Abilities | They follow the best attribute. Because real players are flat, luck decides: 37 real defensemen have Quick release, against 1 invented one | J2 |
| Real players | Ceilings and contracts of real players are made up | M2 |
| Development | Forwards and defensemen grow and fade in the same way. Aged 18 to 20 they gain about 7 points in five years, spread evenly over all attributes. Only the user's club can choose a training focus | J3, J4 |
| Goalies | One attribute decides everything | J5 |
| Tactics | Seven options had no measurable effect in 300 pairs of games: 1-3-1 and Left wing lock in the neutral zone, Overload on offence and on the power play, Umbrella, Diamond, Aggressive penalty kill | M4 to M7 |
| Tactics | Drop pass costs 5 shots a game. Shoot on sight wins 10 more games of 100, so everybody should use it | M3, M5 |
| Clubs | Other clubs draw their tactics at random when the league is made and never change them | M10 |
| Abilities | What they do in a game has no measurement in `scripts/effects.mjs` | M9 |

The numbers for tactics are in `docs/validation/effects-0.7.0.json`. "No measurable" means smaller than the noise of 300 pairs, not proven to be zero.

## Sessions

Take your own list from top to bottom. A session that turns out too big is split, and the rest becomes a new one.

### Stage 1: the players are right

| Session | One question | Done when |
| --- | --- | --- |
| **M1** Attribute calculation | Do a real player's attributes describe the player? | Attributes within a player differ as much as for invented ones, defensemen shoot worse than forwards, overall ratings stay, goals are within 0.2 of invented lineups over 800 games |
| **J1** Shortlist draft | Does the assistant draft who I listed? | Take available prospects in shortlist order, skipping those already picked. Fall back to scouts when the list runs out. Verify manual picks and other clubs still work |
| **J2** Ability assignment | Does each player have abilities that fit him? | Abilities follow position and strengths for real and invented players, the best have the most, a career still gives and takes them each year |
| **M2** Ceilings and contracts of real players | Is the first day believable? | Young stars have room to grow, veterans do not, every club is under the cap, and nobody is paid far from his rating |

### Stage 2: how they grow, and how they play

| Session | One question | Done when |
| --- | --- | --- |
| **J3** Development of forwards | Do centres, wingers and types of forward grow differently? | Skill, power and defensive forwards end up different, ice time and focus matter, other clubs choose a focus too, line targets hold for 30 seasons |
| **J4** Development of defensemen | Do defensemen take longer, and grow in their own way? | The same for offensive and defensive defensemen, with a later peak if measured data supports it |
| **J5** Development of goalies | Can a goalie be late, streaky or a sure thing? | Starters and backups stay at their level for 30 seasons, and late starters exist |
| **J6** Ceilings and camp | Do some fail and some surprise, for a reason? | Late rounds give nearer 30% of roster places, the number of stars is level |
| **M3** Plays out of the own zone | Does every breakout and entry have a use? | Each option helps in one way and costs in another. Drop pass is worth choosing sometimes |
| **M4** Forecheck and neutral zone | Can I see and measure each system? | Every option changes something measurable, and players stand where the system says |
| **M5** Plays in the attacking zone | Do cycle, overload, net-front and point play look different? | The same, and no shooting choice is best for everyone |
| **M6** Power play | Do 1-3-1, Umbrella and Overload differ? | Different shots from different places, success near 19% |
| **M7** Penalty kill | Do Box, Diamond, Wedge and Aggressive differ? | The same, and shorthanded goals fall towards 0.13 a game |
| **M8** Faceoff plays | Can a won draw become a play? | Set plays after draws in all three zones, faceoff ratings and Faceoff ace matter. Done by jsim19: [measurements](../validation/faceoffs.md) |
| **M9** Abilities on the ice | Does each of the 16 do what its text says? | A measured effect for each one, none so strong that it decides games |

### Stage 3: the people who decide

| Session | One question | Done when |
| --- | --- | --- |
| **J7** Coaches and staff | Is a better coach worth the money? | Each staff role has a measured effect, shown to the user |
| **J8** Scouting | Do more scouting days give better picks? | Ranges get narrower where scouts work, and true ratings never show |
| **J9** Draft classes | Do classes differ in strength and position? | Classes differ, and the long-term targets hold |
| **J10** Morale and recent play | Do players react to what I do? | Every reason shown can be caused and fixed by the user |
| **M10** Clubs' coaches | Do other clubs play to their strengths? | Tactics and lines fit the roster, and change after a bad spell or a new coach |
| **M11** Trades | Would a real manager say yes? | No repeatable way to win trades, clubs get no worse |
| **M12** Contracts and free agency | Do pay, length and clauses follow the player? | Payroll and buyouts stay in their ranges for 30 seasons |

### Stage 4: the world, 0.6 and later

| Session | One question |
| --- | --- |
| **M13** Long careers | What slows a 32-club career after 20 seasons? |
| **M14** Leagues abroad, then **M15** moving abroad | Can players leave and come back? |
| **J11** Pages for the leagues abroad, photos of coaches, flags in lists | Can everybody be opened, and does Back return? |
| **M16** Rules by era, then **J12** scenarios | Do today's rules give the same results as before? Both done by jsim19: [scenarios](../HISTORICAL_SCENARIOS.md). M16 does not have to be done again |

