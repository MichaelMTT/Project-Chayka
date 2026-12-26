# Roadmap

Built up to 0.5.4-beta.1. The next work is a list of focused sessions, one subject each, in the [team plan](docs/TEAM_PLAN.md#sessions). Details on what is missing: [KNOWN_ISSUES](KNOWN_ISSUES.md).

| Version | Goal | State |
| --- | --- | --- |
| 0.1 Independent foundation | The game runs, saves and ships alone. P0 bugs fixed | Built |
| 0.2 Hockey intelligence | Ratings calibration (BL-001), value model used by clubs, better scouting and depth decisions | Built in 0.2.0 to 0.2.3 |
| 0.3 Deeper organization | Inbox, calendar, finances and draft as pages of their own. Owner goals and ticket income | Built in 0.3.0 and 0.3.1 |
| 0.4 Match experience | Extra-attacker units, replays by moment, coaching feedback | Built in 0.4.0 to 0.4.2 |
| 0.5 World | Other leagues and tournaments at several levels of detail | Prospect leagues and a junior tournament built in 0.5.0 to 0.5.2, own pictures and lineups in 0.5.3 |
| 0.5.4 shared build | Both developers and testers get the same pictures and tables in each Windows package | M0 automation and asset verification |
| 0.5.4 betas, stage 1 | Players are right: attributes, abilities, ceilings, contracts, shortlist draft | M1 and J1 first, then J2 and M2 |
| 0.5.4 betas, stage 2 | Growth for forwards, defenders and goalies. Plays for every zone and special teams | Planned: J3 to J6, M3 to M9 |
| 0.5.4 betas, stage 3 | Coaches, scouting, morale, trades and contracts | Planned: J7 to J10, M10 to M12 |
| 0.6 World and history | Leagues abroad, moving between leagues, rules by era, scenarios | Planned: M13 to M16, J11, J12 |
| 1.0 | Fifty-season careers at full size without slowing down, signed builds | Planned |

## Left from 0.2

1. **BL-001.** Built in 0.2.0: new seeds still miss the first two targets (87.9 and 83.0 against 88 and 84). Recheck after M1 and J2 before closing #1. See [SIMULATION_REALISM](docs/SIMULATION_REALISM.md).
2. Built in 0.2.2: clubs judge players by what they add to the lineup, and get better by it. See [PLAYER_VALUATION](docs/PLAYER_VALUATION.md).
3. Size more than halved in 0.1.3. Long careers still slow down. See the size figures in [TESTING](docs/TESTING.md).
