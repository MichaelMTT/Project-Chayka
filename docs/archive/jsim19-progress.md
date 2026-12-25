# jsim19 progress

## Engine merge, December 24, 2026

Branch `jsim19/engine-merge` from `michael/franchise-engine` at `4f4e84d`. It has its own worktree, so the unfinished Advance day work on `jsim19/box-score-checks` is untouched.

### First checks, before any change

- `npm run build` passed. JavaScript 186 passed, 0 failed, 0 skipped.
- Career lab, seeds 100 to 105, six seasons each: 36 seasons, 0 failed, 0 with problems. Seed 104 was over the cap at three monthly checks, by 0.675, 5.15 and 1.05 million. This matches the handoff.

### Salary cap during the season

- Cause, confirmed by checking every club every day: relief for a long injury ends 24 days before the player is back. Computer clubs were checked only on days they play. A club could stay over until its next game, and a club out of the playoffs was never checked again. All 10 cases found started on a day relief ended.
- Fix: `nextDay` in `sim/franchise/season.mts` now checks every computer club each day of the season and playoffs. Only a club over the cap is changed, with the same waiver rule as before. The user's club is still left to the user.
- Test: `tests/js/salaryCap.test.cjs`. The computer club test failed before the fix, both cases pass now.
- Daily check on seed 104 with the live engine and seeds 1 to 6 with the preview engine: 55 club-days over the cap before, 0 after, of about 36,700.
- How games play did not change, so the engine stays at 0.3.0.

### Checks after the fix

- Build passed. JavaScript 188 passed, 0 failed, 0 skipped. `git diff --check` was clean.
- Python 225 passed, 1 failed, 8 skipped. The failure is `test_staged_app_keeps_relative_helpers`, which needs symlink rights. This worktree has no `.venv`, so the one in the main checkout was used.
- `docs/validation/careers-0.3.0.json` was run again: 36 seasons, 0 failed, 0 with problems, no club over the cap at any monthly check and no season without a statistics check.
- `docs/validation/careers-0.3.0-full.json`, 32 clubs and 82 games, was run again too: 3 seasons, 5,915 games, 0 failed, 0 with problems, no club over the cap at any monthly check.
- Not checked: the app window, since nothing in the interface changed, and anything in NHL 27.

### Next

A plan for calibration and for connecting the companion waits for jsim19's OK. Engine 0.3.0 is frozen as the first step of that work, before any change to how games play.
## Sim events, December 24, 2026

Research only, no app code changed. `docs/sim-events.md` lists every dated event of a franchise year, what it changes in the save and a suggested order for Blue Line's own engine.

- An isolated copy of the game simulated April 10 to November 2, 2027 on a disposable Anaheim career, with saves around each event. The comparison saves are in the trial folder under `native/`.
- The calendar table `bMUH` moves its dates every season. In 2027-28 the trade deadline is March 7 and the NHL season ends April 17.
- Ratings change in bulk five times: January 1, around March 1, the season's end, the playoffs' end and September 13.
- The draft lottery and entry draft are small, located writes. September 13 is the largest and gives the save the layout of a brand-new career.
- No event has been written by Blue Line yet. No build or tests were run for this section because only documents changed.
- Why a long Blue Line career crashes: the main suspect is a day counter that Advance day does not move forward, not January 1 itself. Tests that change only the counter are still running. See `The day counter` in `docs/sim-events.md`.
- Only these two documents are pushed, to jsim19's fork. The Advance day code described below is still local.
- Next: finish the counter tests. If they confirm it, jsim19 decides whether Advance day should write the counter.

## Advance day, December 24, 2026

Branch `jsim19/box-score-checks` from upstream `e60c4bf` (v2.0.0). Uncommitted, not pushed. jsim19 approved local edits to Michael's files for this test. Michael has not seen them.

### What it does

An Advance day button beside the franchise date simulates that day's games and moves the opened save to the next day. NHL 27 does not run. When the career is loaded in the game later, it shows the same day and results.

It works on test copies only. The button appears for a manual slot in the configured save folder when that folder is inside `trials/`, and never in a packaged build. The Python side checks the folder again.

`scripts/test-app.ps1` opens Blue Line on copies of the live careers with its own settings folder. `-Fresh` makes new copies and keeps the previous ones.

### Files

- New: `src/renderer/models/simulation.mts` (Blue Line's own estimate of a game, no NHL 27 code), `src/main/play-day.mjs`, `python/day_forward.py`, `python/day_pack.py`, `python/day_lz4.py`, `src/renderer/components/AdvanceDay.tsx`, `scripts/test-app.ps1`, two test files.
- Michael's files changed: `python/service.py` (`/advance`), `python/slot_write.py` (can also copy `param.bin`), `desktop.cjs`, `preload.cjs`, `types.ts`, `main.tsx`, `Shell.tsx`. The revision, checksum, backup and closed-game checks are used as they are. Restore now also returns the load-list date.

### What is written

Date, NHL and AHL results, club totals, last ten and streaks, head-to-head records, daily payroll, player and goalie season lines, career game counters, injury days, the game log behind box scores and the date in the load list. Preseason games go to the preseason records and lines. Before writing, club totals, head-to-head records and a sample of stored records are recomputed from the source. Any difference stops the write.

### Seen in NHL 27

Isolated game, disposable copies.

1. Anaheim, advanced with the button in the app from November 1 to 2: the game showed the same record, scores and date.
2. Anaheim, January 1, after 61 Blue Line days in a row: record 23-15-3 and goals for and against matched Blue Line. The game then played January 1 itself, applied player growth and saved.
3. St. Louis, preseason September 18 to 19: scores and Utah's 1-0-0 were ours.
4. St. Louis, opening night September 29 to 30: all five scores were ours.
5. Anaheim to the playoffs, sharing the season: Blue Line to January 1, the game played January 1, Blue Line to February 27, the game to March 1 with its trade deadline prompts, Blue Line to April 10, the game to April 12. The game completed the season and scheduled Anaheim at Nashville in the playoffs.
6. Earlier, on Anaheim: box score periods, events and the Anaheim skater table, Pacific standings, and new dates in the load list after a game restart.

### Checked in files only

- In the game's own January 2 save, all 1,232 earlier results and every game log row were kept, and no season line was lost or lowered. Blue Line moved that save to January 3. That copy was not loaded in the game.
- Payroll matched the game within $6 per club. Injury timers matched for 46 of 49 injured players.
- A whole season without the game ran without errors: 84 games for all 32 NHL clubs, 72 for all 32 AHL clubs, club totals consistent. It cannot be continued in the game, see below.

### Days left to the game

NHL 27 keeps a yearly calendar (table `bMUH`). It holds player growth on January 1, the trade deadline on March 1, the end of the season on April 11 and entries on September 17, 24, 25 and 27 and February 27. Blue Line does not reproduce them.

A chain that skipped January 1 still advanced in the game on January 5, where the event ran late. The same chain hung the game on February 15 and crashed it on April 10, 11 and 12. With January 1 played by the game, February 15 advanced normally. Why the skipped chain fails is not known. Moving the two repeating entries to future dates or using a shorter game log did not help.

Blue Line now refuses the day before and the day of such an entry, and September 26 to 28 when the game sets final rosters and the salary cap. In this season that is 15 days in the game and 192 in Blue Line. The monthly entry (November 1, December 1 and so on) is skipped. No harm was seen, but what it does is not known.

### Checked in the app

- St. Louis, five presses in a row from September 18 to 23 with the final code, 14 to 16 seconds each. The sixth stopped before September 24 with a message. Most of that is re-reading the save for the backup and verification checks.
- Restore from Results → Active save and backups returned the career and the load-list date to the day before.
- Vancouver, a brand-new career: refused with a message, file unchanged. The game has to advance such a career once, because it creates the results sections then.
- Overview at 1360 and 960 pixels without horizontal overflow.

### Limits

- Playoffs and the off-season are refused.
- New injuries, relief goalies, morale, player growth, scouting, trade offers, trades, signings, waivers, news and CPU roster moves are not simulated. The game still handles its own on days it plays.
- Penalty times are not matched to power-play goals. Shot locations follow league averages. The series streak ignores earlier seasons and its rule matches the game only partly.
- How much ratings matter is a guess. AHL ratings are raised to the NHL average and use NHL rates.
- Not checked in game: AHL screens, away skater, goalie and three stars screens, player career pages, Boston and Vancouver after a first native day.

### For Michael

- `python/events.py` reads the first two periods in the wrong order. In the game Edmonton scored 4-3-0 by period and Vancouver had 7-11-8 shots. Blue Line reads 3-4-0 and 11-7-8.
- `packaging/package_windows.py` says day advancement was retired in 1.1.1, and it does not ship `src/renderer/models`. Shipping this would need a decision and a packaging change.
- On the Overview at 960 pixels the weekday in the next-game panel can be cut off. This was there before.

### Checks

Build passed. JavaScript 105 passed, 0 failed, 0 skipped. Python 237 passed, 1 failed, 8 skipped. The failure is `test_staged_app_keeps_relative_helpers`, which needs symlink rights. `git diff --check` was clean. All 60 live save files kept their hashes.

### Next

Use the test app on more days and careers. Then decide with Michael on the new save write and his files before anything is pushed.

## v1.4 packaged checks and matchup report

Branch `jsim19/v14-franchise-reports` starts at `c5d5ed254160f48d3d88c99e5657028bd827406e`, identical to v1.4.0. Report commit `033733660077bb8288183f55fc575dca2e28fd78`.

### Packaged workflow reproduction

Windows, disposable manual BeAGM1, Anaheim Ducks, November 1, 2026. Used separate copies of installed 1.3.0 and 1.4.0 with an Electron test entry point, one isolated profile and unchanged packaged renderers. Tested profile continuity across package versions and a 1.4 restart. The user installed the upgrade. Installer execution and second-PC discovery were not tested here.

1. Seed a roster assignment, watchlist and individual test portrait under 1.3. Open the same revision in 1.4 and restart. Storage values matched and the app reported Custom portrait.
2. Switch NHL/AHL Overview and Roster. The affiliate leaders included Phillips with 16 points. Rotating lineup groups shifted the action bar by 0 px. In Edit NHL lineup fill gaps, drag the first two occupied forward slots to swap, use Enter on both Swap buttons, clear the second slot and drop into it. All passed using synthetic drag events and Chromium keyboard input.
3. In Statistics choose goalies and AHL. Move GP before SV/G in Customize columns. Advance to page 2 and open Full profile, then Back. AHL and G persisted. Reordering reset the page to 1. A separate pass without reordering retained page 2. The preference survived restart.
4. Under Results choose All NHL teams, open a score and go back. The team scope persisted. Captured companion summaries for Tampa Bay at Nashville (REG), Buffalo at Los Angeles (OT) and Florida at Winnipeg (SO). Only final scores and finish were verified here.
5. In Studio open Players, search Husso, open Full profile and return. Search persisted. Teams and Change Log opened. The latter had no prior revision in this isolated profile.

| Emulated display | CSS viewport | AHL goalie pages for 69 records |
| --- | --- | --- |
| 1920 × 1080 | 1920 × 1080 | 6 |
| 3440 × 1440 | 3440 × 1440 | 4 |
| 1920 × 1080 at 125% | 1536 × 864 | 10 |

### First feature batch

In the rebuilt UI choose Overview → Matchup report. Ottawa at Anaheim showed both Kreider and Terry on six assists. The goalie table includes Brossoit’s Anaheim appearance sample even after reassignment. Club totals follow stored team, season, league and stage identifiers. The next fixture determines preseason versus regular season. Missing samples stay unavailable. The report fit the three viewports above and 1024 × 768 with no horizontal overflow. Back returned to Overview.

The only integration is in Overview.tsx using the existing WorkspaceDialog and browse callback. No shared shell, styles, native writes or parser changes. Production build passed, 72 Node tests passed with zero skips, and git diff --check passed. No Python fixtures added.

### Remaining batches

No new direct NHL 27 checks in this pass. Next compare AHL player totals, decisions and standings with game screens. Keep affiliate schedules unavailable until verified. Then capture in-game REG/OT/SO evidence and coordinate Results integration, followed by scouting and career comparisons and two-profile commissioner planning.

## In-game follow-up for comments 4, 5 and 12

This supersedes the initial estimates below. Tests used isolated copies on NHL 27. All 21 files in the original save manifest retained their hashes. No game data is included here.

### Goalie decisions

The season reader now adds regulation, OT and shootout wins. OTL includes shootout losses. GP can include relief appearances without a decision. The read-only change is in adapter.py. Playoff and simulated league wins remain unavailable until their layouts are independently verified.

Compared with Stats Central on November 1, 2026, using the individual player lines. Each entry below matched the game in W–L–OTL order.

| Team | Goalie | Goalie |
| --- | --- | --- |
| Anaheim | Husso 3–2–1 in 9 GP | Dostal 2–1–0 |
| Detroit | Gibson 7–5–1 | Tarasov 1–2–0 |
| Utah | Vejmelka 7–6–0 | Talbot 1–1–0 |

All 32 regular-season team win and OTL totals reconciled against completed games. Detroit and Utah had extra individual losses in NHL 27 itself. Preserve those lines. The September preseason copy matched all 24 teams with results. On the November copy, preseason wins and losses each matched 31 of 32 teams and OTL matched 32. AHL decisions still need direct comparison.

### Standings

All 32 places matched Team Stats → Entire League on November 1. St. Louis now ranks sixth ahead of the Rangers. After points, GP, RW, ROW and W, events.py applies [NHL head-to-head rules](https://www.nhl.com/info/standings-info/tie-breaking-procedure), then differential and goals including shootout awards. Team ID stabilizes unresolved ties. If any tied club lacks comparable games after odd-game removal, the group skips head-to-head. Multi-club and odd-game cases have fixture coverage.

### Potential

On a September 17 St. Louis copy, exported only Jimmy Snuggerud’s potential from Other AHL to Franchise. Player Info showed Franchise, MED, 85 OVR both on first load and after saving in NHL 27, exiting and explicitly reloading the manual slot. The existing writer worked for this case. On the November copy, Cam Talbot stored Starter but displayed Fringe Starter, Exact, 80 OVR. Profiles now flag the possibility from age 27. Do not change overall or accuracy to force a label.

Production build, 68 Node tests and 193 default Python tests passed. Two additional opt-in tests passed on a disposable manual copy, covering potential-only export and ratings replacement and restoration. The separate contract export suite was outside this follow-up.

## v1.3.0 testing feedback

Branch `jsim19/release-feedback-130` from upstream `e118af4`. Numbers refer to the [tester’s additional comments](https://github.com/jsim19/blue-line/tree/jsim19/v1.3.0-testing-review). Unmarked checklist items remain untested.

| Comments | Changes and remaining checks |
| --- | --- |
| 1 | Portrait controls disclose shared scope. A per-career override still needs a stable career key and migration plan. |
| 2–3 | Profiles and dashboard show saved return dates and unmapped injury codes. Compare the same player and sim date in game before adding diagnoses or assuming when the game reveals a date. |
| 4–5 | Marked estimated goalie wins and unverified losses and OTL. Documented the existing standings order. Michael should check relief appearances, overtime decisions and tied teams against the same save before changing the reader. |
| 6 | Results use the controlled team's W/L and color even for previously seen games. Other clubs stay neutral. |
| 7, 9–10 | Unsigned rights and affiliate-only records appear separately. Only signed organization deals feed payroll. Exact cap reconciliation still needs retention, buyouts and accrual. |
| 8, 11–13 | Overall and potential reflect stored fields. Two-way pay alone cannot establish waiver status. Michael should verify a single ratings edit and contract change after a game save and reload before expanding bulk edits. No editor or save-write changes here. |
| 14 | Scouting centre starts alphabetically with ratings hidden. Reveal enables potential filtering, rating comparisons and overall sorting. Full profiles prompt first. Other editor screens are outside this change. |

### Checks

- Production build and 68 Node tests passed. Python had 182 passes and two opt-in save-write skips.
- Ran the desktop build against a disposable BeAGM0 copy. The Blues' 2–4 loss displayed in red. Win direction was covered by a fixture. Salary cap showed 59 records, separate unsigned and affiliate rows and no main panel overflow at 1024 and 1344 px. Scouting hid, revealed and hid ratings again.
- No live game edit or in-game verification. For follow-up, compare the same slot, team, stage and date before and after a manual game reload.

## v1.3 follow-up after PR #10

Branch `jsim19/lineup-career-preflight` from canonical master `17f3ff3e258d527697c6a508a7d40d3d03c439ff`. The fork fast-forwarded eight commits. PR #10 is merged. The earlier branch instruction in the release prompt is historical. The local verification tree matched upstream before changes. No changes to Michael's Studio, API, desktop, packaging, native or Python files.

### Remaining work addressed

- Roster → Line boards → Check current boards against save calls the existing read-only lineupReview bridge. Both NHL and AHL issue lists are visible. Edits, undo, snapshot changes and failed checks discard old results. A successful review does not apply lines, verify captain assignments or grant waiver clearance.
- Named drafts and JSON → Review saved → Check original draft sends the original text, including its saved revision. Newer snapshots require local reconciliation before checking active boards. The original draft remains untouched. Compare the same export in Studio → Lineup check.
- Overview → GM inbox → explicitly open a career → GM journal → Observed organization changes. Filter the report and confirm the full interval only after checking both snapshots belong to this career. Same-day changes are supported. Observed changes appear separately from personal entries and standings records. Repeated identical changes within the same interval collapse. Duplicate, missing or zero player IDs do not create profile links. In particular, an interval with no stable player identifier cannot prove a transaction.
- Existing plans, watchlists, portraits and board formats need no migration. Journal observations use the existing item format. Back up planning data before rollback. Older clients can show the new observation text as an ordinary journal entry.

### Checks and reproduction

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q -rs
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- 64 Node tests passed. Python reported 182 passed, two optional tests skipped and one Starlette deprecation warning. Production build passed with bundler warnings. Diff checks passed.
- Both skipped tests passed separately using disposable inputs. BLUE_CONTRACT_SLOT enabled test_contract_exports.py. Salary, term, type and combined exports each verified 33 checksums and retained registrations. BLUE_TEST_SLOT and BLUE_MOCK_IDLE=1 enabled test_ratings_roundtrip.py on pytest temporary copies. Only process idle detection was mocked. Reparse, backup and byte-identical restore passed. These are file checks, not a live overwrite.
- Windows integration used isolated Electron app copies with the installed 1.1.3 runtime, branch sources and disposable September Blues data. The PR #10 build saved a custom synthetic portrait and a two-club line draft. After process restart with the same isolated profile, this branch recovered the portrait and draft. Space activated original-draft validation. Both local checks and Michael's Studio smoke reported three NHL and three AHL vacancies. The stale Studio draft was rejected. The new smoke verified clearing results on change and undo.
- Reproduce with Electron running `scripts/board-preflight-smoke.cjs` and `scripts/lineup-smoke.cjs` separately. Pass `--trial-slot=blueline-<32 lowercase hex digits>/BeAGM0` for an existing disposable trial with both lineups available. The harness uses temporary user data. The Windows run loaded each script as the isolated app entry point with a hidden window.
- Synthetic same-day observations in the isolated renderer produced 23 distinct entries from 46 inputs. Reopening the selected journal did not offer them again. Dashboard, player profile, line checks and journal showed no horizontal page overflow at 1024 and 1344 CSS pixels.

### Still open

The published 1.1.4 → 1.2.0 installer restart, rollback, second-PC discovery, screen reader and October Ottawa BeAGM8 checklist remain unverified. No live transaction, recall, injury substitution, game-day advance or contract reload was performed. A real later draft class is still needed. Michael owns native eligibility and deployment. No additional shared interface is needed for this change.

Next use disposable same-career snapshots immediately before and after an in-game roster move. Compare saved plans in both validators, inspect changed assignments and verify the observed interval once in the selected journal. Recheck injuries, both clubs' registration and waiver prompts in the game. Do not infer eligibility from a clean preflight.

## v1.3 reconciliation checkpoint

Branch `jsim19/roster-career-reconciliation` from canonical master `b93feaa3368e82a6b4957f0e2185df3b55dc5ed2`. Confirmed v1.2.0 (2b6e4e1) in ancestry. Fork fast-forwarded 19 commits. The isolated baseline matched the canonical Git tree.

### Review steps

1–3. Roster → Line boards → Review both lineups. Compare the active local boards or open a named draft for a new snapshot. Inspect moved, injured, ambiguous, unavailable and duplicate assignments, goalie coverage, scratches, special units and named vacancies. The optional repair clears invalid assignments on both boards. Injured scratches can remain. Apply locally and use Undo. The saved original is preserved. Captain data is unavailable.

4–6. Generate the schema 1 synthetic fixture with `node scripts/synthetic-board.cjs`. The JSON envelope contains a draft plus generated players for the independent validator. Use the draft member as the exported board. Overview → GM inbox shows observed intervals and links uniquely matched players. Roster differences are not confirmed transactions. The journal timeline groups explicit career entries by season and preserves gaps. Undated records stay in the journal.

7–9. Check a saved scouting list under Post-draft tracking. Compare recorded pick with practice rank. Confirm ambiguous links only for the matching snapshot or undo a confirmation. Original notes and mock order stay unchanged. Trade comparison shows roster and injury counts, missing contract inputs and newly opened home slots for both-sided proposals. Opponent gaps are depth estimates. Old commissioner revisions are read-only. Prior decisions stay in history and release their reservations. No waiver or retention decision is inferred.

10–12. Overview → Local planning backup exports schema 1 JSON up to 5 MiB. Only legacy and named watchlists, line drafts, scouting boards, journals, thresholds and local commissioner records are eligible. Review notes before export. Unreadable or suspicious records are omitted and retained locally. No game files, connection settings, photos, credentials or machine locations are required. Conflicts default to keeping local data. Replacing a key replaces the complete record, including the full named watchlist collection if selected. Cancel makes no writes. Undo is available on the current Overview before another restore. Reopen the franchise after restoring. Back up before reverting the branch. Existing storage formats have not changed.

### Evidence and limitations

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- Node checkpoints 52, 54, 56 and 60 passes. Python 178 passed, one optional skipped and one dependency warning. Production build passed with bundler warnings. Diff checks passed.
- The independent Python lineup validator accepted the two complete synthetic 20-player lineups. Adding just PP1 C returned PP1 incomplete. The UI identifies the individual unfilled slots. Python rejects a stale revision outright. The UI permits a local repair preview and additionally checks ownership and term. Michael should reconcile these preconditions before deployment. No native write was requested.
- Model fixtures covered upgrade round trips, ambiguous and missing identities, an edited later class, duplicate observations, season gaps, two commissioner profiles crossing revisions, duplicate imports, conflicting restores and rollback on quota failure.
- Isolated Electron application directory using the installed 1.1.3 shell/runtime with updated branch sources and a disposable September Blues checkpoint. Dashboard, profile, lineup and 616-prospect class showed no horizontal page overflow at 1024 and 1344 CSS pixels. Space opened backup. Export, preview cancellation, restore and undo were exercised. Empty boards showed 40 vacancies, search returned 0 of 616 and the roster panel DOM check found zero unlabeled select, input or textarea controls. The empty-state test exposed repeated vacancy wording, corrected before commit.
- The standard viewer smoke returned false with BeAGM0. It checks an Ottawa October 22 BeAGM8 checkpoint absent here. The installed builds and available installers did not include the published 1.2.0 package. No official installer upgrade, real screen-reader session, live season transition, native deployment or in-game roster edits verified. No private fixtures or generated packages in Git.

### Next verification

Run the unmodified viewer smoke on the intended disposable Ottawa checkpoint in a verified package, then repeat the keyboard and screen-reader tour after an actual profile upgrade. Recheck a later class using a real draft result. Existing optional observedChanges uses player IDs, before/after text, club IDs and baseline/simulation dates. Missing dates suppress interval alerts. Optional future fixture example follows.

~~~json
{"captainPlayerId":null,"activePlayerIds":null,"contractTypeCode":null}
~~~

Numeric IDs and unitless code values require verified mapping. Absent or null fields are unknown. Until supplied, captain and active deployment remain unverified.

## Archived development notes

## Analytics, career and commissioner batch

Branch `jsim19/analytics-career-commissioner` from canonical `10077d3e4cc7cf61c05d4f08a91619a4397483ac`, including PR #8 integration 748864a. Fork master fast-forwarded ten commits. Local baseline tree matched upstream. Reviewed independently of PR #7.

### A · Statistics

Select a group, competition, league, season and minimum games. The CSV contains the filtered team lines in their current sort order. Spreadsheet formula prefixes in text are escaped. Per-game rates and save fraction use stored counts with unknown or zero denominators omitted. Pin up to four lines in one group. Percentiles use same-position team lines meeting the minimum GP, count ties at half weight and show sample size. Higher means numerically higher, including goals against. Changing group or competition clears pins.

Open Club comparison and next opponent for up to four clubs, standings rates and age coverage. Team depth and commitments cover signed NHL rosters only. Opponent gaps assume four forward lines, three defensive pairs and two goalies. Home and away follow the imported schedule order. Switch to preseason to isolate those meetings. No inferred dates or game results.

### B · Overview → GM inbox

Enter an explicit career. Never reuse a name for a replacement franchise unless you intend to share its data. Record observed standings, edit personal objectives, summaries, milestones and notes. Observed high points are maxima of recorded snapshots per season, not cumulative and not asserted as final records. Export the journal separately. Alert settings use regular-season team points, estimated payroll percentage, contract years and days to return. Snooze uses simulation dates. Existing read keys stay intact. Dismissed and snoozed views allow recovery.

Post-draft tracking retains the original board and notes. Matching uses birth, name and ID. A changed or ambiguous identity needs explicit confirmation for the current snapshot. Historical picks come only from the imported draft field for that class. No verified pick does not establish undrafted status.

### C · Local commissioner

Open Online → Local commissioner. Enter a local league, assign unique GM names and mark readiness. Then open Roster → Trade comparison, select assets on both sides and open the same local league. A proposal requires uniquely owned signed NHL players with positive IDs. To counter, change the player selection on the same two clubs. Both approvals must belong to the same revision. Reassigning a club invalidates its pending proposals. Commissioner approval records a local decision only.

Only exchange schema 1 proposal JSON with a 64 KiB limit. It carries proposal ID, snapshot digest, club IDs, numeric player IDs and decision events. No roster files, local paths, GM names, authentication data or artwork. Review incoming history and ownership before confirming. Stale snapshots, duplicate events, conflicting histories and overlapping active assets are blocked. Roles and decisions are unauthenticated planning records. There is no synchronization service, native transaction or simulation.

### Verification

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- Node checkpoints passed 44 tests after A, 46 after B and 49 after C. Python passed 119 with one optional ratings roundtrip skipped and one dependency warning. Production builds passed with bundler warnings. Diff checks passed.
- Fixtures included empty schedules, zero denominators, ties, formula-like text, season resets, slot reuse, renamed and ambiguous players after class changes, two independent file-backed local profiles exchanging synthetic proposals, counters, invalidation, conflicting offers, malformed and oversized imports.
- Windows Electron on disposable copies at 1024 and 1344 CSS pixels. Dashboard, profile, club comparison, preseason opponent, journal, inbox, commissioner and proposal views showed no page-level horizontal overflow. Space opened each group's main disclosure. Recorded standings, added an objective, marked alerts read, assigned two GMs, marked readiness and created a two-sided proposal. The isolated harness accepted confirmation prompts, recorded both approvals and a commissioner decision, pinned two preseason lines, rendered 32 metric meters and exported 432 stat rows plus the header.

### Pending and integration

Not tested in a published installer, with a screen reader or across two physical PCs. No live game edits or simulation. Real post-draft reassociation still needs a later class import. The two-profile exchange was a model test. No authenticated approvals are claimed.

No new required props. Optional verified example for Michael follows.

~~~json
{"prospectUid":null,"draftOutcome":null,"schedulePhase":null,"deployedPlayerIds":null}
~~~

A stable prospect UID would be a string, outcome a confirmed selected or undrafted value, schedule phase a verified competition label, deployment a list of numeric IDs. Null or absent means unknown. Do not infer outcomes from missing records.

Next reproduce a renamed prospect on a disposable later-season import, check the confirmed identity against the saved board, and repeat a counter across isolated packaged profiles. Export journals and proposals before rollback. Earlier builds ignore the additional local keys. Existing watchlists, line plans, scouting boards and game saves require no migration.

## Scouting, draft planning and GM reports

Branch `jsim19/scouting-draft-inbox` from canonical master `d3d8ab230450438751f1b47b1c7801d8be07d286` including PR #6 integration 7a63622. Fork master matched after a nine-commit fast-forward. No PR #7 dependency. All changes are local planning and reporting. No native transaction, save writer, Studio report or version changes.

### Review path

1. Roster → Scouting centre. Select an imported draft year. Search with or without accents, filter by position, country, potential, hand and age at the simulation date. Missing overall sorts last. Open a profile and return to the filtered class.
2. Under Personal assignments select a career explicitly. Create a named list for the class. Use a fresh career name for a replacement save. The board never opens from slot or team alone. Assignment edits save locally. Due dates are compared with the simulation date. Ambiguous or missing identities retain their notes. Confirm a filtered replacement only when sure of identity.
3. Rank using Move up and Move down, pin favorites, compare up to four players of one group. Select a different group after deselecting the current group. Export JSON before replacing or resetting. Schema 1 files up to 1 MiB must match career and class. Review differences before replacing the active list. Undo history is local to the open list.
4. Supply a comma-separated practice order. Each selection advances the order. Best available uses stored overall. Reopen the career and list to resume. Undo pick works after reopening. No actual lottery, pick ownership, pick trades or scouting accuracy are inferred.
5. Overview → GM inbox. Enter the same career name. Inspect due reviews, injuries and recorded returns, expiring contracts, session lineup issues and observed moves. Expand for source details. Open profiles where unambiguous. Dismiss and restore alerts under the selected career. Imports with the same observation tuple collapse. A team change cannot prove a trade.
6. Roster → Trade comparison → Depth and salary review. Inspect both clubs before and after hypothetical outgoing and incoming players. Overview → Roster outlook shows a baseline. Primary-position targets assume four lines, three pairs and two goalies. Missing pay suppresses affected differences. The controlled club can also review vacancies on its local NHL board. Opponent deployment is unavailable.

### Tests and evidence

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- 42 Node tests passed, including all PR #6 and watchlist/portrait regressions. Fixtures cover unknown classes, reused and missing identifiers, same-slot career separation, corrupt boards, explicit reconciliation, resumed undo, deduplication, missing pay and inverse deltas. Python reported 119 passes, one optional ratings roundtrip skipped and one Starlette deprecation warning. TypeScript and Vite passed with bundler warnings. Diff checks passed.
- Isolated Windows Electron harness on disposable saves. Four imported classes from 2026 through 2029. Opened scouting by Space, created a list, added two prospects, changed rank, pinned a favorite, opened a profile and returned. Reopened a mock at 1 of 2 and undid to 0 of 2. Exercised inbox read, dismiss and restore. Dashboard, scouting, prospect profile, mock and trade report had no horizontal overflow at 1024 and 1344 CSS pixels. Exported a two-entry board and cancelled the reimport preview.
- Two disposable snapshots dated September 17 and 18, 2026 had 193 observed league changes. The controlled club retained its 23 eligible NHL and 24 eligible AHL identities. A separate in-memory fixture selected another club with a real changed roster from those same imports. PR #6 reconciliation detected the revision change, left the moved player's slot empty and preserved the original draft. No game transaction was established.
- Not verified in a packaged release, with a screen reader, or during live gameplay. No live saves touched. A controlled-club movement and an injury return still need a suitable pair of snapshots.

### Integration requests and rollback

Uses existing League, Player and open(player) props. Illustrative optional inputs for Michael if verified later follow.

~~~json
{"prospectUid":null,"pickOwnerTeamId":null,"pickNumber":12,"scoutingAccuracyPercent":null,"observedMovePlayerId":null}
~~~

UID would be a stable string across imports. Team and player IDs are integers, pick number is one-based, accuracy is 0–100 percent. Null or absent means unknown. Currently a prospect uses player ID, date of birth and name within an explicitly chosen class and career. Name changes can require manual reconciliation. Moves lack stable IDs. No retention, clauses, waivers or acceptance odds assumed.

Next check a packaged import of a changed class and confirm an unresolved assignment can be reattached only after explicit confirmation. Export boards before rollback. Previous versions ignore blue-scout-v1 and blue-inbox-v1 storage. No watchlist, line draft or save migration.

## Organization and planning batch

Branch `jsim19/organization-planning` from upstream master `e341c9a4a3ed55b8ce899370430f8ddd4993fe0f`, including integration 18206cb. PR #5 is merged. The fork's master was fast-forwarded 22 commits before branching. The GitHub connector supplied the canonical tree. The isolated Windows worktree matched its tree hash before edits.

### Delivered

1. Roster → Organization depth groups imported records once. Only a confirmed affiliate and matching owner with signed status and positive term qualify for boards. Unresolved includes conflicting owners, off-club loans and ambiguous identities. Filter by position, hand, health or contract and open a player to inspect.
2. Roster → Line boards supports independent NHL and AHL assignments. Use keyboard selects, Swap twice, Clear, Undo or confirmed reset. Best lines fills empty even-strength positions in depth order by stored overall, skipping injured and already assigned players. Check vacancies, mismatches, duplicate slots, stale identities and scratches. Special teams allow reuse between units.
3. Named drafts are immutable local snapshots under `blue-lines-v1/`. Type or select a career and draft. Save with a fresh name. Review a saved draft or import schema 1 JSON of at most 64 KiB. Compare current, requested and reconciled assignments. Enter the source career before applying an import. Missing or traded players leave holes. Exports include player identities and the snapshot revision. Share only intentionally.
4. Overview → Roster outlook checks session boards and links injured and expiring players. Estimates carry flat salaries through the stored term for three seasons with missing values counted separately. Includes affiliates. No native cap calculation.
5. Roster → Trade comparison uses confirmed signed NHL roster players from two clubs in the season. Estimated cap changes use full annual salary exchanged and assume NHL deployment. Unknown pay prevents a numeric delta. No acceptance odds or transaction submission.
6. Acceptance results below. The new panels do not invoke a native writer. Game deployment and save operations remain separate. Existing roster move plans do not automatically feed the new boards.

### Checks

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- 119 Python passes, one optional test skipped, one Starlette deprecation warning. 35 Node passes including PR #5 legacy watchlist and portrait fallback tests. Production build passed with bundler warnings. Diff and staged path checks passed.
- Fixture coverage includes empty affiliates, duplicate names and identities, trades, health and position conflicts, repeated special teams, stale revisions, malformed or oversized imports, missing salary and inverse trade deltas.
- Isolated Windows Electron harness using installed runtime and copied save. Observed 59 organization records, 47 owned contracts, 24 expiring, no recorded injuries. Dashboard, depth, profile, lines and trade screens had no horizontal overflow at 1024 and 1344 CSS pixels. Used Down and Enter on a player selector, filled both boards, saved a named draft, cleared an affiliate wing, reviewed the difference and applied it. Exported and reimported JSON. Apply was disabled until career confirmation. A one-for-one trade showed opposite estimated changes of USD 1,605,000.
- Optional ratings test with BLUE_TEST_SLOT pointing to a disposable copy reached the production idle guard and refused replacement with Faceoff running. Separate run with BLUE_MOCK_IDLE=1 and the same disposable source passed in 104.32 s. Only process-idle detection was mocked inside the temporary fixture. Verified two rating edits, reparse, backup and byte-identical restore.
- No live franchise change, game reload, installer test or full assistive technology pass. Watchlist and portrait checks this batch were automated regressions.

### Integration requests and limitations

Components use the existing League and player profile callback. Example fixture fragment for the current data contract follows.

~~~json
{"controlledTeam":0,"overview":{"affiliate":42},"players":[{"playerId":7,"owner":0,"team":42,"statusCode":0,"term":2,"salary":900000,"injury":null}]}
~~~

IDs are numeric, salary is annual USD, term is remaining seasons. A null affiliate disables affiliate eligibility. Missing salary is unknown. Missing or invalid drafts leave current boards untouched. Career selection remains manual because a stable career identifier is unavailable.

Michael should confirm optional saved deployment by club and slot, pick ownership, retention amounts in annual USD, waiver status, captain assignments and contract clauses before those indicators or assets are enabled. Unknown fields should be absent or null. Please distinguish unavailable readings from verified negative values. There is no native transaction or deployment request from these views.

### Next review and rollback

Reopen a saved draft after a real roster change on a disposable career. Confirm that a moved player leaves a vacancy and the previous draft stays available. Check packaged keyboard and screen-reader behavior and verify return dates on a save with injuries. Returning to the prior build ignores these drafts. Export before rollback for portability. No save migration is needed.

## Target 1.2

Branch `jsim19/watchlist-portraits` from MichaelMTT/blue-line master `1850ea0c9baa480762a4644dd16a785e12a82199`.

- `0135aa4` validates the active source in custom, linked, game and initials order. Rejects stale writes and late scan results.
- `1177951` adds explicit named watchlists and a read-only Abilities and gear section. No app version, save format or game automation changes.
- [Verification and migration](watchlist-portraits.md) records 115 Python and 24 Node passes, successful build and diff checks, Windows viewport and keyboard results and remaining limitations.

## Integration contract

No new shared API required. ProfileEquipment receives the current Player and version string. It calls the existing fields reader with a snapshot version, byte offset, numeric player ID and empty values. Example fixture request and response fragment follow.

~~~json
{"version":"fixture","offset":1234,"playerId":7,"values":{}}
~~~

~~~json
{"helmet":{"value":23,"choices":{"23":"CCM FitLite"}}}
~~~

Helmet, jersey tuck, shoulder pads and experimental Elite Edges use unitless numeric choice codes. Missing or unknown values are omitted. Failed reads prompt reopening. The portrait source action uses the existing photos bridge and returns a display label. A changed snapshot or installation invalidates outstanding operations.

## Next review

Use disposable same-slot, same-team franchises. Copy v1 into a named list in the first, reopen the second and confirm it starts unselected. Check a known eligible skater against the game for Elite Edges and gear. Repeat keyboard navigation and assistive technology checks in the packaged target build. Live NHL rendering, a full screen-reader pass and multi-season continuity are unverified.

After review and merge, branch from updated master for 1.3. Start with organization depth and NHL/AHL lineup fixtures. Keep special teams and lineup proposals local until deployment is verified. Include injury, captain and waiver indicators only where supported.
