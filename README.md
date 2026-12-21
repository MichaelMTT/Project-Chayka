# Blue Line
Windows development build. Use Launch.cmd on this machine. For a fresh checkout install Python 3.12 and Node 24, then run in PowerShell

    py -3.12 -m venv .venv
    .venv/Scripts/python -m pip install -r requirements.txt
    npm ci
    npm start

Choose a BeAGM directory. Reload after the game finishes saving. Export to a new JSON filename. SQLite snapshots in Electron userData/history.db contain player data and paths. They cannot restore game files. Keep game backups separately.

## Compatibility
- Tested with CrossCrease Faceoff BeAGM0 and BeAGM12, 8 inner frames. INDEX spans, outer and nested LZ4, DB08 header/data CRCs and source change checks use Bobic1983's parser. Stale CRCs reject import. Other layouts untested.
- Tested read-only team and player browsing, search, salary and remaining term, API and snapshot round trip. Team labels may use upstream fallback names. Salary is a stored field, not computed payroll. Contract status codes and raw statistics need more validation. Player offsets identify rows within one snapshot only.
- Controlled team requires unavailable schema metadata. Simulation date, writing, historical browsing, simulation, installer and multiplayer unsupported.

Run npm test for synthetic rejection tests. For optional integration use .venv/Scripts/python verify.py "path-to-slot" to export local JSON under ignored exports/. Run node_modules/.bin/electron.cmd . --smoke "path-to-slot" for the Granlund search check on the initial franchise.

## Sources
Vendor code from https://github.com/Bobic1983/nhl27-savegame-editor at 998e69b0664958894d61022b85b0e735d7ed9f10. MIT and notices in vendor. No upstream GUI launched. Reference review covered repository trees and README files for MyMaddenFranchiseRelease, madden-franchise-editor, madden-franchise, nhl27-pc-faceoff and KytyPS5-nhl. Keep the parser independent of Electron and restrict local access to main-process IPC. No emulator control assumed.

