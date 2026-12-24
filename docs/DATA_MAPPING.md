# Data mapping notes

How Blue Line reads franchise saves, and what has been checked against the game. See [SAVE_FORMAT.md](SAVE_FORMAT.md) for field scope.

## Compatibility
- Tested with CrossCrease Faceoff BeAGM0 and BeAGM12, 8 inner frames. INDEX spans, outer and nested LZ4, DB08 header/data CRCs and source change checks use Bobic1983's parser. Stale CRCs reject import. Other layouts untested.
- Tested read-only team and player browsing, search, salary and remaining term, API and snapshot round trip. Team labels may use upstream fallback names. Salary is a stored field, not computed payroll. Contract status codes and raw statistics need more validation. Player offsets identify rows within one snapshot only.
- Verified player exports can be applied to their exact active manual slot from Results. Trial saves remain isolated. Changing native GM ownership is unsupported.

Run npm test for synthetic rejection tests. For optional integration use .venv/Scripts/python verify.py "path-to-slot" to export local JSON under ignored exports/. See the October workspace check below.

## Sources
Vendor code from https://github.com/Bobic1983/nhl27-savegame-editor at 998e69b0664958894d61022b85b0e735d7ed9f10. MIT and notices in vendor. No upstream GUI launched. Reference review covered repository trees and README files for MyMaddenFranchiseRelease, madden-franchise-editor, madden-franchise, nhl27-pc-faceoff and KytyPS5-nhl. Keep the parser independent of Electron and restrict local access to main-process IPC.



## Dashboard
Confirmed against the initial BeAGM0 screen on 16 September 2026. Read a unique IGRW table by its DB08 fields ZBjI (tier), toWX (key), SbfX (value biased by 2^31), ZpXz (type). Validate key = 7 x type + tier. Type 5 identifies NHL and affiliate teams at tiers 0 and 1. Tier 0 type 0 uses the upstream injury calendar epoch. The starting date and October checkpoints were confirmed in-game. Types 30, 31 and 120 provide floor, cap and enable flag. Require agreement between MuLx and core payroll. The dashboard uses the annual estimate described below. Commitments assume flat annual salaries and no roster changes. See season mapping below. Widget visibility is local to this device.


## Season mapping
scripts/launch/Launch October.cmd opens BeAGM8. Launch.cmd retains BeAGM0. The --smoke --home --october Electron check expects the October 22 test checkpoint and default widgets.

- DB08 qnvy uses KWpX 9/0 for preseason/regular, xMjj 0 for NHL, Yhkq home and vMOr away. Dates use zero-based Kswi and JKLp with IGRW type 25 and January rollover. Validated September and October against the calendar. Later seasons untested.
- Join OYPk by vfEq. zmTO and kHFP are home and away goals. hZcU marks extra time, CBgE with MHrI marks shootouts. Regular-season standings omit shootout deciding goals in GF/GA. Checked all Atlantic records against the October 22 screen. Standings are computed, without full native tiebreaks. No playoff support.
- Activity reads jnbu type SxMf 0 and 6 only. YGzl minus 32768 is the player ID. dXSB and khYJ minus one identify destination and source. HBfc uses the save calendar. The feed may omit manual assignments. Compare distinct imports of the same folder separately using unique roster IDs, name and city. Slot reuse and intermediate moves may affect comparisons.
- Injury dates are stored estimates. In-game clearance may occur earlier. Unknown diagnoses remain unconfirmed.

## Box scores

DB08 table `OYPk` holds one record per completed game: goals and shots by period, overtime and shootout goals, faceoffs, penalty minutes, power play goals and chances, short-handed and empty-net goals, the goalie of record, the winning goal and three stars. The totals match every club's season statistics in the test saves.

Two limits apply. The order of the first and second period fields is inferred and has not been compared with a game screen. The save does not store skater lines for each game. Blue Line compares season totals between two opened saves and shows lines only when a club played exactly one new game and the goals and shots match its box score.

## October workspace
Use scripts/launch/Launch October.cmd for CrossCrease BeAGM8. Run npm run build and then node_modules/.bin/electron.cmd . --smoke --home --october to test against the October 22 checkpoint. The Electron smoke test uses a temporary storage partition for local assignments.

- Roster planner covers the controlled organization, including affiliates, unsigned rights, injuries and local assignment scenarios. Plans use the exact paired file digest. Reset plan clears them. No waiver, lineup or game legality checks are performed.
- Expand Line combinations on the NHL or AHL tab to plan even strength, goalies, power play and penalty kill. Choose the NHL or AHL tab for the club to edit. Deploy swaps among dressed forwards, defenders, the two goalies, or within each of the first two power-play and penalty-kill units. The special teams controls use the English 5-on-4 and 4-on-5 layouts. Use names already on that unit. Full auto-fill is a planning suggestion and can include players unavailable on a unit. Leave unrelated slots empty. Blue Line checks visible names and pauses on unrecognized screens. Unassigned teammates may swap places.
- For a healthy scratch, mark the outgoing NHL skater Scratch, open Plan, choose the skater’s exact current even-strength slot, then select a healthy scratched replacement. Blue Line checks the outgoing name and the in-game substitution prompt. Injured replacements and goalie scratches are unsupported. Use a separate checkpoint for a roster move before deploying lines. Close previous trial windows before starting a new deployment.
- For a game-native transaction, review one move in Plan and choose Apply move in isolated game. Blue Line checks the confirmation and applies a send-down only when the screen explicitly says No Waivers. It selects Best Lines when a lineup repair is required. Both workflows use the English RC15 menus and create a new same-day checkpoint under Results. Open that checkpoint to continue. If recognition fails, inspect the isolated window and discard the trial or finish manually. Unsaved partial edits may remain in the trial. In Plan, review signed call-ups and demotions for experimental export. The export refuses file growth. If blocked, make the move in the trial instead.
- In Results, start and load a franchise, make changes in the game and choose Save File > Create New File without advancing. Import same-day edits checks team, date and completed games before archiving a child checkpoint. Open that checkpoint to continue.
- Match created players to unowned records in the same draft year and position. Bulk replacements change names, handedness and portrait visibility only. No new database records are created.
- Open a profile from the roster, dashboard, league, contracts or stats. Position-specific attributes come from the upstream editor. Unknown nationalities and unverified draft details are suppressed. Stored potential may differ from in-game scouting or age-adjusted labels. Career history outside the parsed season lines is unavailable.
- Statistics exposes individual team lines, with separate NHL and AHL filters. Rates and goalie wins follow nhl27_stats.derive. NHL team splits use regular-season results without shootout deciding goals in GF/GA.
- Salary cap shows signed contracts and projects current annual salaries at a flat rate. The estimate follows nhl27_payroll.contribution with the saved league minimum plus $375,000 of one-way relief. Unadjusted room excludes retention, buyouts, daily accrual, extensions and future cap changes. It cannot certify compliance. The raw stored payroll can be prorated in season and is not used as annual spend.
