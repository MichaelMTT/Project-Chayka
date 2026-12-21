# Blue Line
Windows development build. Use Launch.cmd on this machine. For a fresh checkout install Python 3.12 and Node 24, then run in PowerShell

    py -3.12 -m venv .venv
    .venv/Scripts/python -m pip install -r requirements.txt
    npm ci
    npm start

Launch.cmd opens the CrossCrease Faceoff BeAGM0 under Documents. Use Open franchise to choose another BeAGM directory. Reload after the game finishes saving. Export to a new JSON filename. SQLite snapshots in Electron userData/history.db contain player data and paths. They cannot restore game files. Keep game backups separately.

## Compatibility
- Tested with CrossCrease Faceoff BeAGM0 and BeAGM12, 8 inner frames. INDEX spans, outer and nested LZ4, DB08 header/data CRCs and source change checks use Bobic1983's parser. Stale CRCs reject import. Other layouts untested.
- Tested read-only team and player browsing, search, salary and remaining term, API and snapshot round trip. Team labels may use upstream fallback names. Salary is a stored field, not computed payroll. Contract status codes and raw statistics need more validation. Player offsets identify rows within one snapshot only.
- Writing, historical browsing, simulation, installer and multiplayer unsupported.

Run npm test for synthetic rejection tests. For optional integration use .venv/Scripts/python verify.py "path-to-slot" to export local JSON under ignored exports/. See the October workspace check below.

## Sources
Vendor code from https://github.com/Bobic1983/nhl27-savegame-editor at 998e69b0664958894d61022b85b0e735d7ed9f10. MIT and notices in vendor. No upstream GUI launched. Reference review covered repository trees and README files for MyMaddenFranchiseRelease, madden-franchise-editor, madden-franchise, nhl27-pc-faceoff and KytyPS5-nhl. Keep the parser independent of Electron and restrict local access to main-process IPC. No emulator control assumed.



## Dashboard
Confirmed against the initial BeAGM0 screen on 16 September 2026. Read a unique IGRW table by its DB08 fields ZBjI (tier), toWX (key), SbfX (value biased by 2^31), ZpXz (type). Validate key = 7 x type + tier. Type 5 identifies NHL and affiliate teams at tiers 0 and 1. Tier 0 type 0 uses the upstream injury calendar epoch. The starting date and October checkpoints were confirmed in-game. Types 30, 31 and 120 provide floor, cap and enable flag. Require agreement between MuLx and core payroll. The dashboard uses the annual estimate described below. Commitments assume flat annual salaries and no roster changes. See season mapping below. Widget visibility is local to this device.


## Season mapping
Launch October.cmd opens BeAGM8. Launch.cmd retains BeAGM0. The --smoke --home --october Electron check expects the October 22 test checkpoint and default widgets.

- DB08 qnvy uses KWpX 9/0 for preseason/regular, xMjj 0 for NHL, Yhkq home and vMOr away. Dates use zero-based Kswi and JKLp with IGRW type 25 and January rollover. Validated September and October against the calendar. Later seasons untested.
- Join OYPk by vfEq. zmTO and kHFP are home and away goals. hZcU marks extra time, CBgE with MHrI marks shootouts. Regular-season standings omit shootout deciding goals in GF/GA. Checked all Atlantic records against the October 22 screen. Standings are computed, without full native tiebreaks. No playoff support.
- Activity reads jnbu type SxMf 0 and 6 only. YGzl minus 32768 is the player ID. dXSB and khYJ minus one identify destination and source. HBfc uses the save calendar. The feed may omit manual assignments. Compare distinct imports of the same folder separately using unique roster IDs, name and city. Slot reuse and intermediate moves may affect comparisons.
- Injury dates are stored estimates. In-game clearance may occur earlier. Unknown diagnoses remain unconfirmed.

## October workspace
Use Launch October.cmd for CrossCrease BeAGM8. Run npm run build and then node_modules/.bin/electron.cmd . --smoke --home --october to test against the October 22 checkpoint. The Electron smoke test uses a temporary storage partition for local assignments.

- Roster planner covers the controlled organization, including affiliates, unsigned rights, injuries and local assignment scenarios. Plans use the exact paired file digest. Reset plan clears them. No waiver, lineup or game legality checks are performed.
- Open a profile from the roster, dashboard, league, contracts or stats. Position-specific attributes come from the upstream editor. Unknown nationalities and unverified draft details are suppressed. Stored potential may differ from in-game scouting or age-adjusted labels. Career history outside the parsed season lines is unavailable.
- Statistics exposes individual team lines, with separate NHL and AHL filters. Rates and goalie wins follow nhl27_stats.derive. NHL team splits use regular-season results without shootout deciding goals in GF/GA.
- Salary cap shows signed contracts and projects current annual salaries at a flat rate. The estimate follows nhl27_payroll.contribution with the saved league minimum plus $375,000 of one-way relief. Unadjusted room excludes retention, buyouts, daily accrual, extensions and future cap changes. It cannot certify compliance. The raw stored payroll can be prorated in season and is not used as annual spend.

## Photos and navigation
Use Ctrl+K to find a player on any page. Photos links one local folder. Use unique full names (accent-insensitive) or positive enabled portrait IDs, for example Tim Stutzle.jpg or 20377.png on the tested October checkpoint. Matching uses direct children only. Relink or reload to rescan. PNG and JPEG files up to 12 MB are supported. A profile override stores a resized PNG in Electron userData/local-photos. Reset photo removes that override. Unlink folder forgets the folder without deleting the originals. No photos are packaged or included in JSON.

## Simulation feasibility
Results monitors SHA-256 of both files in the open slot every five seconds. Advance manually in NHL 27, save to that slot and wait for saving to finish. Reload to run full validation. Newly completed games are highlighted against the previous distinct in-session snapshot on refresh, with matching team, year, slot and nondecreasing date. Opening another slot starts a new comparison. A changed hash alone cannot prove that saving is finished.

The installed RC15 executable contains KYTY_INPUT_PIPE and KYTY_INPUT_FILE. Faceoff's inputPipe.cpp documents controller input and frame capture, and hostInput.cpp initializes the optional test hooks. No dedicated franchise advance command was identified. No emulator controls are enabled or sent. Controller automation still requires a disposable test franchise, positive menu detection, prompt handling and a verified save/reload cycle before use.

- https://github.com/MatusRiedl/nhl27-pc-faceoff/blob/HEAD/src/graphics/presentation/window/inputPipe.cpp
- https://github.com/MatusRiedl/nhl27-pc-faceoff/blob/HEAD/src/graphics/presentation/window/hostInput.cpp

Run node --test media.test.cjs for filename matching and save pair changes. The media test mocks the native image decoder. The October Electron check verifies the roster preview and 14 finished Ottawa games.
