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

Run npm test for synthetic rejection tests. For optional integration use .venv/Scripts/python verify.py "path-to-slot" to export local JSON under ignored exports/. Run node_modules/.bin/electron.cmd . --smoke "path-to-slot" for the Granlund search check on the initial franchise.

## Sources
Vendor code from https://github.com/Bobic1983/nhl27-savegame-editor at 998e69b0664958894d61022b85b0e735d7ed9f10. MIT and notices in vendor. No upstream GUI launched. Reference review covered repository trees and README files for MyMaddenFranchiseRelease, madden-franchise-editor, madden-franchise, nhl27-pc-faceoff and KytyPS5-nhl. Keep the parser independent of Electron and restrict local access to main-process IPC. No emulator control assumed.



## Dashboard
Confirmed against the initial BeAGM0 screen on 16 September 2026. Read a unique IGRW table by its DB08 fields ZBjI (tier), toWX (key), SbfX (value biased by 2^31), ZpXz (type). Validate key = 7 x type + tier. Type 5 identifies NHL and affiliate teams at tiers 0 and 1. Tier 0 type 0 uses the upstream injury calendar epoch. Only this starting date has been confirmed in-game. Types 30, 31 and 120 provide floor, cap and enable flag. Require agreement between MuLx and core payroll. Remaining space is calculated. Commitments assume flat annual salaries and no roster changes. See season mapping below. Widget visibility is local to this device.


## Season mapping
- Tested on the initial BeAGM0. qnvy uses KWpX 9/0 for preseason/regular, xMjj 0 for NHL, Yhkq and vMOr for the team pair. Home/away order is unconfirmed. Infer dates using zero-based Kswi and JKLp with season year IGRW type 25 and January rollover. Calendar validated structurally only. Suppress inconsistent slates.
- Opening records are derived only before the first regular fixture. Rankings and game results are unavailable. Do not extrapolate a zero record into the season.
- Injury flags follow the upstream player date/type check. The current save has no flagged players. Positive cases tested synthetically.
- Transactions shows observed assignment changes since the previous distinct import for this folder, slot and controlled team. Match unique roster ID plus name and city. Missed intermediate moves, identity changes and slot reuse limit accuracy. This is not a native transaction history. Validating results and transaction records needs a separate advanced save and known game outcomes and moves.
