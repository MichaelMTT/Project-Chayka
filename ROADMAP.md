# Roadmap

Only v0.1 is built. The rest is planned, in this order. Details on what is missing: [KNOWN_ISSUES](KNOWN_ISSUES.md).

| Version | Goal | State |
| --- | --- | --- |
| 0.1 Independent foundation | The game runs, saves and ships alone. P0 bugs fixed | Built |
| 0.2 Hockey intelligence | Ratings calibration (BL-001), prospect completeness (BL-002), value model used by clubs, better scouting and depth decisions | Next |
| 0.3 Deeper organization | Inbox, calendar, finances and draft as pages of their own. Owner goals and ticket income | Planned |
| 0.4 Match experience | Improve the 2D viewer: extra-attacker units, replays by moment, coaching feedback | Planned |
| 0.5 World | Other leagues and tournaments at several levels of detail | Planned |
| 0.6 History | Scenarios with rules by era, from data the user may use | Planned |
| 1.0 | Fifty-season careers at full size without slowing down, signed builds | Planned |

## Next steps for 0.2

1. **BL-001.** Move the lineup targets (first line 88+, second 84, third 80, fourth 77) together with `worth`, growth, the rating curves in the engine and the import scale. Changing one alone breaks salaries or scoring. Baseline numbers are in [SIMULATION_REALISM](docs/SIMULATION_REALISM.md).
2. **BL-002.** A completeness report for imported prospects: source, league, rights holder, duplicates and records that were dropped, each with a reason.
3. Use [player value](docs/PLAYER_VALUATION.md) in trades and free agency next to age, need and direction, and test that clubs get no worse.
4. Keep long careers small and fast. See the size figures in [TESTING](docs/TESTING.md).
