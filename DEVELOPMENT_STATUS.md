# Development status

Last updated 2026-12-28. Beta.21 includes J20 game drawing and J21 live coaching, beta.23 J22 movement and tactics (live 0.17.0). J23, the game screen with the ice first, is built. M32 adds the December 27 roster snapshot, team preferences and manual saving. See [M32 validation](docs/validation/M32.md) for sources, model limits and measurements.

M34 follows beta.22. New careers set owner targets after the market is known, use actual playoff qualification and retain youth games earned on the club. Existing careers keep their prior rules. The shared plan lists the remaining ownership and business work.

M42 adds position filters and counts. M35 adds multi-year agreements for new schedules over 40 games. M36 delegates ticket pricing and adds a seasonal staff investment request. M49 checks CPU rosters during training camp. M43 stabilizes line selection. M50 uses medical estimates in line errors. M44 adds a fourth draft year to standard careers and explains unavailable picks. M45 saves viewer preferences on the device. No career migration.

## Works, and was checked

- M46 shares Summary after one game. Typecheck, 613 tests and smoke passed. In 48 live games, period totals matched all 40 regulation, 5 overtime and 3 shootout scores. Replayed one of each. Electron checked simulation, recording, replay and four sizes. Playoff navigation and missing recordings were not exercised manually.

- M45 passed typecheck, 611 tests and smoke. Electron restored preferences in a second exhibition and after restart with and without club art. Checked 1× and 16× across four sizes. Did not try an installed upgrade or manually play a full career game.

- M44 passed typecheck, 609 tests, smoke, five draft rollovers and 3,922 games across 20 short seasons. Camp cap checks now catch expiring injury relief. A 32-team start showed 28 picks per club at four window sizes. Real opening pick transfers are unverified. See M51.

- M50 passed typecheck, 598 tests and smoke. Checked medical wording for skaters and goalies and current relief at 25, 24 and seven days remaining. The Contracts page fit four window sizes with and without artwork. Current payroll remains visible, so users may infer changes in eligibility.

- M43 passed typecheck, 597 tests and Electron smoke. All four line views held their position during hover, selection and keyboard focus at four window sizes with and without artwork. Full power play names fit their boxes. Dragging between units was not tested.

- M49 passed typecheck, 562 tests and smoke. The 24th roster spot came from an injured player counting again between camp and opening night. The live career lab ran 8,379 games across four careers of four 84-game seasons. All 112 CPU opening checks passed. Four 32-team starts added 124 clean checks. No manual season playthrough.

- M36 passed typecheck, 547 tests and smoke. Finances fit at four window sizes with and without pictures. Checked the policy and investment controls. On 128 supplied starts, staff chose Access 60 times, Renewals 32 and Premium 36. Four staff budget shortfalls fell to zero. Markets are simulated and have not been calibrated against club financial records.

- M35 passed typecheck, 544 tests, smoke and the Owner page at four sizes with and without pictures. The 128-start audit went from 12 direction conflicts and six youth goals without eligible active players to zero of each. Three seeds finished three 84-game seasons each. Seed 1 reports rid above the roster limit at rollover, also reproduced on beta.25. See M49. No full season played by hand.

- M42 passed typecheck, 532 tests, Electron smoke including independent trade filters, and layout checks at four window sizes with and without art. Opening-day statistics were empty in the layout trial. No manual full-season playthrough.

- M34 passed typecheck, 519 tests and Electron smoke. Across 128 supplied starts, recalculating the opening books changed 0 financial targets (previously 118). Six four-season trials completed 4,711 games without a reported failure. The audit still found 12 conflicts with club direction and six youth objectives without an eligible active player. See M35.

- M32 passed typecheck, 515 tests and the Electron smoke test including a 16-asset proposal and manual save with reload. In six four-season careers, 4,711 games finished without reported problems after correcting same-day waiver claims. Three supplied-roster seasons met CPU payroll limits at both starts. Full keyboard coverage and disk failure recovery remain untested.

- J33, season events, first part: `tests/js/events.test.cjs` checks a series against its games, the lottery against the draft order with and without NHL rules, and the stage of Home. Played from February to the next training camp in the built app with a club that lost in the first round, and from opening night to draft day with one that won a round. Looked at 1024x768, 1280x720, 1440x900 and 1920x1080. Not tried: a screen reader, the installed app and a club that wins the championship. The links to Summary wait for M46.
- J33, draft board: `events.test.cjs` checks the board against the picks made, and that one pick at a time gives the same draft as jumping ahead. `draftPage.test.cjs` drafts a whole class on the page. Drafted all seven rounds with a 32-club career in the built app. Looked at 1024x768, 1280x720, 1440x900 and 1920x1080. Not tried: a screen reader and the installed app.
- J25, development rules: development.test.cjs checks learning by season, ice time, injuries and coaches. The league keeps its strength over 21 seasons in four stand-in leagues, see LEAGUE_BEHAVIOUR.md. Not measured with the live engine or 82 games. The history (peaks.mts, peaks.test.cjs) keeps the staff's estimate of each camp in the optional `scouting.peaks`, for the user's players only. It is copied once and never changed, and older careers start one at their next camp.
- J24, captains: `leaders.test.cjs` checks who gets a letter, what the reasons add up to, that losing the C fades and counts once, that injuries cost nothing, that the user may go without a captain, and that damaged letters are refused. `Club.leaders` is a new optional field, and the career format stays 11. Used in the built app in a career from an older version: the advice taken, the captain changed a week later, the player page and the warning in a trade. Looked at the page at four window sizes. Not tried: a season by hand with a captain traded, a screen reader and the installed app.
- J24, friendships and reactions: `friends.test.cjs` checks what makes friends, that a trade counts once for each player and fades, that what the page shows is what happens, that young players do not mind selling, that a scratched leader bothers friends while an injury or a suspension does not, and that damaged data are refused. `Club.trades` is a new optional field, and the career format stays 11. `market.mts` calls it once in `swap`. A suspension no longer looks like being benched. In the built app, in an older career: a trade made by hand, the reasons on six players' pages, the message in the Inbox. Not tried: an offer from another club accepted by hand, a leader scratched by hand, a screen reader and the installed app.
- J32, boards and needs: `draftRoom.test.cjs` checks the boards, who stands alone, that a hidden rating changes nothing, and that a trade, age and contracts change the needs. Looked at in the built app at four window sizes, early and late in a season and on the clock at a draft. Not tried: a trade by hand to see the needs change, a screen reader and the installed app.
- J32, mock drafts: `mocks.test.cjs` checks the three days, that a version never changes, that hidden ratings change nothing in the staff's mock, that damaged ones are refused, and a full small season into the next camp. Older careers open without them. `scouting.mocks` is a new optional field, and the career format stays 11. Looked at in the built app after the deadline, on draft day and after a restart, and at four window sizes after the draft. Not tried: the midseason version on screen, a screen reader and the installed app.
- J27, advice on recalls: `advice.test.cjs` checks what each of the staff goes by, that they can disagree, and that asking changes nothing. Looked at in the built app at four window sizes in an older career, with a recall made from the advice. Not tried: a goalie or a hurt player on screen, a screen reader and the installed app. Staff cannot act for the user yet (M40).
- J27, specialities: `specialities.test.cjs` checks that strengths and weaknesses even out, that a coach who suits the players can beat a better one, and what the Staff page counts. With an edge of 0 the older digests match exactly. Looked at in the built app at four window sizes, with a hire in an older career. Not tried: a screen reader, the installed app and a full season by hand.
- J34, medical reports: `tests/js/medical.test.cjs` checks how often a window holds the day by trainer, that estimates only change at a check, and who may never be cleared early. A simulated season has the same digest as before, apart from the texts of the messages. Looked at in the built app at four window sizes, in a new career and one from an older version. Not tried: a screen reader, the installed app and a full season by hand.
- J23: `tests/js/gameScreen.test.cjs` checks the quick changes, the assistant's sentences against the game, the numbers before and since a change, and that a game coached this way replays to the same digest. Looked at in the built app at four window sizes, with and without the art folder, live, in a replay and with a recording from an older engine. Not tried: a screen reader and the installed app.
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
| AHL | The supplied 2026 start has full affiliate lineups. M24 still needs strength and startup measurements. M25 covers league structure. |
| Other professional leagues | No code |
| Historical scenarios | Six starts with a goal, two of them by the rules of 1972–73 and 1992–93. Real clubs and players of a season, no salary cap and older contracts are not built |

## Windows beta

A folder on the user's computer gives logos, photos and flags, and also lineups, head coaches and ratings. Checked with a real folder: 32 lineups, 760 players, 756 photos and 32 coaches. 759 of 760 keep the exact overall. The other one is a centre limited by his faceoffs. `docs/ASSETS.md` describes it.

[PR 37](https://github.com/MichaelMTT/Project-Chayka/pull/37) added the folder support. [PR 38](https://github.com/MichaelMTT/Project-Chayka/pull/38) added packaging and fixed the average overall and offer sheet date. Both passed CI. The beta build passed 229 tests. Its smoke test did not start where it was built, but passes on the same computer outside that session. Run `npm run assets` in a fresh checkout to use the shared lineups. Windows packaging restores and verifies all 17,861 files automatically.

## Next

- M11 merged in beta.19. Public Actions runs succeeded. Next is M33. Start in `docs/validation/M32.md`, `docs/CONTRACTS.md` and `src/renderer/sim/franchise/localRatings.mts`. M51 follows. See `docs/TEAM_PLAN.md`.
- Live 0.14.0 (M22) plays at NHL 2024–25 levels: goals, shots, save percentage, power play and goals by defensemen. Numbers: `docs/SIMULATION_REALISM.md`. `tunelab.mjs` still prints the NHL 27 column.
- Check a fresh install, the folder picker, both corrected displays and a full season with the supplied lineups. Verify that the career reopens.

`docs/TEAM_PLAN.md` holds the sessions, with an owner for each file. M1 is implemented in localRatings.mts. See docs/validation/M1-attributes.md for the 800-game checks. M1 passed GitHub CI. M2 in create.mts passed 254 tests. All 32 supplied clubs met the cap and floor on seeds 100-104. The Electron smoke test still needs verification. M3a adjusts entries on live 0.8.0 and preserves 0.7.0 replays. See docs/validation/effects-entries-0.8.0.json. M3b found 0.25 fewer own-zone giveaways and 0.70 fewer shots per game against a 2-1-2 on the existing engine. See docs/validation/reverse.md. M4a adds live 0.9.0 with neutral-zone rotations. Checked simulated frame samples, not the Electron viewer. Over 800 games each, supplied lineups scored 6.491 goals per game and generated ones 6.295. Watch the gap and opponent carries in docs/validation/neutral-0.9.0.json. M4b rotates support around the pressure forwards in live 0.10.0. See docs/validation/forecheck-0.10.0.json. The supplied shooting follow-up reduced the scoring gap to 0.127 on 1,600 fresh games per roster. See docs/validation/forward-finishing.md. M5 adds screens, rebound support and chance-dependent shooting on live 0.11.0. In 800 games per roster, generated scoring was 6.116 and supplied scoring 6.119. See docs/validation/attack-0.11.0.json. M6 measured 20.3% conversion in 3,600 games. See docs/validation/power-play.md for the right-side bias of Overload. M7 changes shorthanded rushes on live 0.12.0. See docs/validation/penalty-kill-0.12.0.json. On 1,200 fresh games per roster, generated and supplied teams scored 0.139 and 0.171 shorthanded goals per game against a 0.13 target. Power plays converted at 17.8% and 18.2%. M8, done by jsim19, adds plays after a won draw on live 0.13.0. See docs/validation/faceoffs.md. Next is M9, abilities on the ice.

Beta.5 adds browser device sign-in, Windows-encrypted sessions and verified file updates. Only managed builds older than the current and previous launches are eligible for cleanup. Modified folders are skipped. Beta.6 adds average speed and remaining time in BetaUpdates.tsx. CI checks private archive byte ranges. M29 makes the extra 3.3 GB Actions archive optional after run 52090136848 hit the quota. The Windows Publish job now stages the candidate from the previous release and runs its smoke test. The beta.14 to beta.15 trial used authenticated CLI access and continued a saved career. Interactive device sign-in and shortcut replacement still need a tester. See README.md.

## Good to know

- Two skills named in the directive are missing. Historical scenarios have six starts, described in `docs/HISTORICAL_SCENARIOS.md`. World simulation has, and `docs/WORLD_SIMULATION.md` describes it for now.
- `gh` works for this repository. The repository is public.
