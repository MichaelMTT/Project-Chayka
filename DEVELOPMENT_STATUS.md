# Development status

Last updated 2026-12-24, version 0.1.0.

## Works, and was checked

- The game runs alone: career, roster, lines, trades, contracts, draft, free agency, playoffs, affiliate, analytics, 2D match, export and import.
- BL-003 to BL-015 are fixed. `tests/js/rosterRules.test.cjs` covers the rules, and the main ones were tried in the window.
- Careers are copied every month and can be restored.
- The Windows package starts, plays and saves in an empty data folder.
- Fifty-season careers with 8 clubs. Numbers and limits are in `docs/TESTING.md`.

## Unfinished

| What | State |
| --- | --- |
| BL-001 ratings too close together | Measured, not changed. `docs/SIMULATION_REALISM.md` |
| BL-002 missing prospects | Not started |
| Player value | Shown to the user, not used by clubs. `docs/PLAYER_VALUATION.md` |
| Fewer stars after decades | Found, cause unknown |
| Save size and speed after many seasons | Measured, not improved |
| Other leagues, tournaments, history | No code. Design notes only |

## Next

Version 0.1.1. `docs/TEAM_PLAN.md` says who does what in each version, on which files, and how to submit it.

## Good to know

- The save tools are frozen in practice. Only their tests are kept passing.
- The skills for world simulation and historical scenarios named in the directive were not written, because there is no code for them to describe.
- `gh` works for this repository. The remote is private.
