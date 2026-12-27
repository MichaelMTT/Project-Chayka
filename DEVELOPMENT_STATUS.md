# Development status

Last updated 2026-12-27. Beta.16 includes M23 and M26. M26 adds league rules to new careers. See [league rules](docs/LEAGUE_RULES.md) for the differences and sources. M30 makes every page fit the window. See `docs/TEAM_PLAN.md` for the current pipeline.

## Works, and was checked

- Beta.18 includes M30 (#91). PR #95 combines that layout with M12, J15, their play-test fixes and M11. In built Electron, 20 views fit at 1024×768, 1280×720, 1440×900 and 1920×1080 with and without local art. Tab reached a button and the console showed no errors. The Offers table can scroll horizontally at 1024 with art. Full keyboard navigation and a packaged build of this combination remain untested.

- The game runs alone: career, roster, lines, trades, contracts, draft, free agency, playoffs, affiliate, analytics, 2D game view, export and import.
- Since 0.1.0: the new rating scale, clubs that judge by lineup, finances, owner goals, inbox, calendar, draft page, extra attacker, moments, notes after a game, prospect leagues and the world juniors. What was tried for each is in its pull request, linked in `docs/archive/TEAM_PLAN_TO_0.5.4.md`.
- BL-003 to BL-015 are fixed. `tests/js/rosterRules.test.cjs` covers the rules, and the main ones were tried in the window.
- Roster assistant (M17), goalie plan (M18), and player cards, game previews and questions on the page instead of popups (M27). Every page was looked at in the built app with the art folder, the main ones without it. Not tried: draft day with the cards, the questions for arbitration, restoring a copy and replacing a career, and the installed app.
- Every page fits the window from 1024×768 to 2560×1440 and only boxes scroll (M30). Looked at in the built app. Playoffs, draft day and July were played through. Not looked at: trade offers with content, arbitration, offer sheets from other clubs and the installed app.
- First goalies start 54 games in the middle with real lineups, 63 at most. `node scripts/goalielab.mjs 3 --local` measures it on the stand-in engine. The effect on goals is not measured.
- Careers are copied every month and can be restored.
- The Windows package starts, plays and saves in an empty data folder.
- Fifty-season careers with 8 clubs. Numbers and limits are in `docs/TESTING.md`.

## Unfinished

| What | State |
| --- | --- |
| BL-001 ratings too close together | Built in 0.2.0. On new seeds the first line ends at 87.9 instead of 88 and the second at 83.0 instead of 84. Michael decides whether that is enough |
| Regulars from rounds 2 to 7 | 38% of roster places after 21 seasons, and round 2 lost some. `docs/LEAGUE_BEHAVIOUR.md` |
| Save size and speed after many seasons | Size more than halved in 0.1.3. Speed not improved |
| AHL | Affiliates play 36 games with nameless players in the empty spots. M24, M25 |
| Other professional leagues | No code |
| Historical scenarios | Six starts with a goal, two of them by the rules of 1972–73 and 1992–93. Real clubs and players of a season, no salary cap and older contracts are not built |

## Windows beta

A folder on the user's computer gives logos, photos and flags, and also lineups, head coaches and ratings. Checked with a real folder: 32 lineups, 760 players, 756 photos and 32 coaches. 759 of 760 keep the exact overall. The other one is a centre limited by his faceoffs. `docs/ASSETS.md` describes it.

[PR 37](https://github.com/MichaelMTT/Project-Chayka/pull/37) added the folder support. [PR 38](https://github.com/MichaelMTT/Project-Chayka/pull/38) added packaging and fixed the average overall and offer sheet date. Both passed CI. The beta build passed 229 tests. Its smoke test did not start where it was built, but passes on the same computer outside that session. Run `npm run assets` in a fresh checkout to use the shared lineups. Windows packaging restores and verifies all 17,861 files automatically.

## Next

- M1 to M8, M12, M16 to M23, M26, M27, M29, M30 and J1 to J19 are merged. M26 passed 467 tests, typecheck and smoke. Three 32-club seeds completed a season and met CPU payroll limits on both opening nights in `node scripts/m26lab.mjs`. The interactive private-account upgrade still needs verification. jsim19 built M12 in Michael's place. M11 is built on michael/M11-trades. In 24 simulated seasons, star movement fell from 16.4% to 5.4% and trades rose from 63.6 to 125.6 per season. See [M11 validation](docs/validation/M11-trades.md). Typecheck, 493 tests and smoke passed locally. Check Actions budget availability and finish CI and publication before M28. M24 follows. Goals and order: `docs/TEAM_PLAN.md`. Causes and numbers: `docs/REALISM_PLAN.md`.
- Live 0.14.0 (M22) plays at NHL 2024–25 levels: goals, shots, save percentage, power play and goals by defensemen. Numbers: `docs/SIMULATION_REALISM.md`. `tunelab.mjs` still prints the NHL 27 column.
- Check a fresh install, the folder picker, both corrected displays and a full season with the supplied lineups. Verify that the career reopens.

`docs/TEAM_PLAN.md` holds the sessions, with an owner for each file. M1 is implemented in localRatings.mts. See docs/validation/M1-attributes.md for the 800-game checks. M1 passed GitHub CI. M2 in create.mts passed 254 tests. All 32 supplied clubs met the cap and floor on seeds 100-104. The Electron smoke test still needs verification. M3a adjusts entries on live 0.8.0 and preserves 0.7.0 replays. See docs/validation/effects-entries-0.8.0.json. M3b found 0.25 fewer own-zone giveaways and 0.70 fewer shots per game against a 2-1-2 on the existing engine. See docs/validation/reverse.md. M4a adds live 0.9.0 with neutral-zone rotations. Checked simulated frame samples, not the Electron viewer. Over 800 games each, supplied lineups scored 6.491 goals per game and generated ones 6.295. Watch the gap and opponent carries in docs/validation/neutral-0.9.0.json. M4b rotates support around the pressure forwards in live 0.10.0. See docs/validation/forecheck-0.10.0.json. The supplied shooting follow-up reduced the scoring gap to 0.127 on 1,600 fresh games per roster. See docs/validation/forward-finishing.md. M5 adds screens, rebound support and chance-dependent shooting on live 0.11.0. In 800 games per roster, generated scoring was 6.116 and supplied scoring 6.119. See docs/validation/attack-0.11.0.json. M6 measured 20.3% conversion in 3,600 games. See docs/validation/power-play.md for the right-side bias of Overload. M7 changes shorthanded rushes on live 0.12.0. See docs/validation/penalty-kill-0.12.0.json. On 1,200 fresh games per roster, generated and supplied teams scored 0.139 and 0.171 shorthanded goals per game against a 0.13 target. Power plays converted at 17.8% and 18.2%. M8, done by jsim19, adds plays after a won draw on live 0.13.0. See docs/validation/faceoffs.md. Next is M9, abilities on the ice.

Beta.5 adds browser device sign-in, Windows-encrypted sessions and verified file updates. Only managed builds older than the current and previous launches are eligible for cleanup. Modified folders are skipped. Beta.6 adds average speed and remaining time in BetaUpdates.tsx. CI checks private archive byte ranges. M29 makes the extra 3.3 GB Actions archive optional after run 52090136848 hit the quota. The Windows Publish job now stages the candidate from the previous release and runs its smoke test. The beta.14 to beta.15 trial used authenticated CLI access and continued a saved career. Interactive device sign-in and shortcut replacement still need a tester. See README.md.

## Good to know

- Two skills named in the directive are missing. Historical scenarios have six starts, described in `docs/HISTORICAL_SCENARIOS.md`. World simulation has, and `docs/WORLD_SIMULATION.md` describes it for now.
- `gh` works for this repository. The remote is private.
