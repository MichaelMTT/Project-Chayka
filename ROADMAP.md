# Roadmap

Built up to 0.5.4-beta.4. The next work is a list of focused sessions, one subject each, in the [team plan](docs/TEAM_PLAN.md#sessions). Details on what is missing: [KNOWN_ISSUES](KNOWN_ISSUES.md).

| Version | Goal | State |
| --- | --- | --- |
| 0.1 Independent foundation | The game runs, saves and ships alone. P0 bugs fixed | Built |
| 0.2 Hockey intelligence | Ratings calibration (BL-001), value model used by clubs, better scouting and depth decisions | Built in 0.2.0 to 0.2.3 |
| 0.3 Deeper organization | Inbox, calendar, finances and draft as pages of their own. Owner goals and ticket income | Built in 0.3.0 and 0.3.1 |
| 0.4 Match experience | Extra-attacker units, replays by moment, coaching feedback | Built in 0.4.0 to 0.4.2 |
| 0.5 World | Other leagues and tournaments at several levels of detail | Prospect leagues and a junior tournament built in 0.5.0 to 0.5.2, own pictures and lineups in 0.5.3 |
| 0.5.4 shared build | Both developers and testers get the same pictures and tables in each Windows package | M0 automation and asset verification |
| 0.5.4 betas | Attributes, abilities, growth, scouting, staff, plays, scenarios, rules by era | Built: M1 to M8, M16, J1 to J12 |
| 0.6 NHL realism, stages A and B | Roster assistant, goalie rotation, recap, NHL scoring, ice time, injuries, ceilings, staff negotiations | Next: M17 to M20, M22, J13, J14, J17, J18 |
| 0.7 A living league, stages C and D | World variation, changing cap, 2026–27 rules, history, trades, negotiations, promises, morale | Planned: M11, M12, M21, M23, M26, J15, J16, J19 |
| 0.8 A bigger league, stage E | More real players, a full AHL, faster long careers | Planned: M13, M24, M25 |
| 1.0 | Abilities measured, CPU coaches, leagues abroad, fifty-season careers at full size, signed builds | Planned: M9, M10, M14, M15 |

## Left from 0.2

1. **BL-001.** Built in 0.2.0: new seeds still miss the first two targets (87.9 and 83.0 against 88 and 84). Recheck after M1 and J2 before closing #1. See [SIMULATION_REALISM](docs/SIMULATION_REALISM.md).
2. Built in 0.2.2: clubs judge players by what they add to the lineup, and get better by it. See [PLAYER_VALUATION](docs/PLAYER_VALUATION.md).
3. Size more than halved in 0.1.3. Long careers still slow down. See the size figures in [TESTING](docs/TESTING.md).
