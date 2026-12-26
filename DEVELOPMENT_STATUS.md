# Development status

Last updated 2026-12-25, version 0.5.2. Everything up to 0.5.2 is merged.

## Works, and was checked

- The game runs alone: career, roster, lines, trades, contracts, draft, free agency, playoffs, affiliate, analytics, 2D match, export and import.
- Since 0.1.0: the new rating scale, clubs that judge by lineup, finances, owner goals, inbox, calendar, draft page, extra attacker, moments, notes after a game, prospect leagues and the world juniors. What was tried for each is in its pull request, linked in `docs/TEAM_PLAN.md`.
- BL-003 to BL-015 are fixed. `tests/js/rosterRules.test.cjs` covers the rules, and the main ones were tried in the window.
- Careers are copied every month and can be restored.
- The Windows package starts, plays and saves in an empty data folder.
- Fifty-season careers with 8 clubs. Numbers and limits are in `docs/TESTING.md`.

## Unfinished

| What | State |
| --- | --- |
| BL-001 ratings too close together | Built in 0.2.0. On new seeds the first line ends at 87.9 instead of 88 and the second at 83.0 instead of 84. Michael decides whether that is enough |
| Regulars from rounds 2 to 7 | 38% of roster places after 21 seasons, and round 2 lost some. `docs/LEAGUE_BEHAVIOUR.md` |
| Save size and speed after many seasons | Size more than halved in 0.1.3. Speed not improved |
| Other professional leagues | No code |
| Historical scenarios | No code. Design notes only |

## In review: 0.5.3

A folder on the user's computer gives logos, photos and flags, and also lineups, head coaches and ratings. Checked with a real folder: 32 lineups, 760 players, 756 photos and 32 coaches. 759 of 760 keep the exact overall. The other one is a centre limited by his faceoffs. The folder is ignored by Git and never in the package. `docs/ASSETS.md` describes it.

## Next

The plan ends at 0.5.2. `ROADMAP.md` has what comes after it: other professional leagues, then history. Add the next versions to `docs/TEAM_PLAN.md` first, with an owner for each file.

## Good to know

- Two skills named in the directive are missing. Historical scenarios have no code yet. World simulation has, and `docs/WORLD_SIMULATION.md` describes it for now.
- `gh` works for this repository. The remote is private.
