# Blue Line · Windows franchise companion

## Experimental standalone career

Run npm run standalone or Launch Standalone.cmd to start an independent original hockey career without starting the native-save service or NHL 27. From the companion, use Career mode. Includes an original league, independent season schedule, simplified tactical match simulation and accelerated 2D spectator. See [the transition plan](docs/STANDALONE_TRANSITION.md) for details.

## Using Blue Line 1.2.0

Open Roster studio for spreadsheet ratings, signed contracts, Development and Change log. The last two compare consecutive imports of the same slot. A reused slot may contain a different career. Review the source dates before attributing a change to gameplay.

Use Roster for organization depth, lineup drafts, scouting, mock drafts and trade comparisons. Online includes a local commissioner workspace. GM roles and approvals are local planning records. Exchanging proposal JSON does not authorize a trade or write to the game.

1. Open Settings and verify three independent locations. Faceoff contains builds/rc15, the game contains eboot.bin and Data, and the save container directly contains Profile0 and BeAGM folders. Change the folders independently for portable or secondary-drive setups. Inspect a slot to populate its verified card. Refresh to discover changes.
2. Review your edits. **Overwrite** backs up the open manual slot, verifies and replaces it, and refreshes Blue Line automatically. Close Faceoff before overwriting. **Export** creates a separate copy and leaves the active slot alone. **Cancel** returns to editing. To apply a separate export later in the same session, use Results → Apply latest export. Never swap the folder manually. In the game choose Franchise → Load and select that slot.
3. To undo, open the same slot and select Results → View backups. Choose a UTC backup, confirm, and restart the game. A restore also creates a backup. Backups are local under the app data folder in slot-backups. Never start the game during a write.
4. Play or simulate in NHL 27. Save in the same slot and choose Results → Reload results. For a different slot use the save picker. Blue Line does not advance days.
5. Private updates check GitHub on startup and every six hours. For manual checks use Settings → Check for updates. Sign in with Git for Windows or GitHub CLI in Program Files using an account with repository access. Choose Download, then Install and restart. Blue Line verifies the installer digest and requests confirmation before closing. The installer is unsigned. Choose Open during setup. Older installations remain available.

## Windows desktop installation

Blue-Line-Setup.exe is an unsigned x64 Windows per-user installer. Extracting the setup payload and running the installed app does not require npm, Python, PowerShell 7 or a system Tesseract installation. Use the Start menu shortcut Blue Line. The game and RC15 emulator remain separate. The bundled app uses Windows PowerShell and requires local scripts to be allowed. Each setup build installs to its own folder under LocalAppData/Programs/Blue Line. Checkpoints remain in Electron userData. For development use the source instructions below.

## Peer GM sessions

1. Open the franchise on the host. In Online choose the club and create a unique invitation for that GM. A pending invitation reserves the team. Send the invitation privately. Network addresses can be included.
2. The guest opens Join online league without a save, pastes the invitation and shares the generated response privately with the host. The host checks the sender and accepts the response. No account service is used. Invitations and responses are for a single connection.
3. With no ICE server, peers need a direct route, typically a LAN or VPN. For other networks configure your own STUN or TURN service on both ends before generating codes. Network policies may require a relay. Never share relay passwords in chat.
4. The guest sees only their assigned club's roster and can set a 20-player depth chart, propose a speed change and send instructions. The host validates the roster and save version before receiving plans. The host can review a proposal and export a separate copy. Depth charts are plans and do not rewrite the game's lines.
5. Host and guests coordinate readiness. Play in NHL 27 and reopen the updated save to refresh results.

# Blue Line
Windows development build. Use Launch.cmd on this machine. For a fresh checkout install Python 3.12 and Node 24, then run in PowerShell

    py -3.12 -m venv .venv
    .venv/Scripts/python -m pip install -r requirements.txt
    py -m pip install Pillow
    npm ci
    npm start

Set up Blue Line.cmd automates those commands. Launch Latest.cmd opens the most recently archived checkpoint. Launch.cmd opens BeAGM0 in the configured save folder (default Documents/CrossCrease/Faceoff/_SaveData/PPSA34063). Use Open franchise to choose another BeAGM directory. Reload after the game finishes saving. Export to a new JSON filename. SQLite snapshots in Electron userData/history.db contain player data and paths. They cannot restore game files. Keep game backups separately.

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
Launch October.cmd opens BeAGM8. Launch.cmd retains BeAGM0. The --smoke --home --october Electron check expects the October 22 test checkpoint and default widgets.

- DB08 qnvy uses KWpX 9/0 for preseason/regular, xMjj 0 for NHL, Yhkq home and vMOr away. Dates use zero-based Kswi and JKLp with IGRW type 25 and January rollover. Validated September and October against the calendar. Later seasons untested.
- Join OYPk by vfEq. zmTO and kHFP are home and away goals. hZcU marks extra time, CBgE with MHrI marks shootouts. Regular-season standings omit shootout deciding goals in GF/GA. Checked all Atlantic records against the October 22 screen. Standings are computed, without full native tiebreaks. No playoff support.
- Activity reads jnbu type SxMf 0 and 6 only. YGzl minus 32768 is the player ID. dXSB and khYJ minus one identify destination and source. HBfc uses the save calendar. The feed may omit manual assignments. Compare distinct imports of the same folder separately using unique roster IDs, name and city. Slot reuse and intermediate moves may affect comparisons.
- Injury dates are stored estimates. In-game clearance may occur earlier. Unknown diagnoses remain unconfirmed.

## October workspace
Use Launch October.cmd for CrossCrease BeAGM8. Run npm run build and then node_modules/.bin/electron.cmd . --smoke --home --october to test against the October 22 checkpoint. The Electron smoke test uses a temporary storage partition for local assignments.

- Roster planner covers the controlled organization, including affiliates, unsigned rights, injuries and local assignment scenarios. Plans use the exact paired file digest. Reset plan clears them. No waiver, lineup or game legality checks are performed.
- Expand Line combinations on the NHL or AHL tab to plan even strength, goalies, power play and penalty kill. Choose the NHL or AHL tab for the club to edit. Deploy swaps among dressed forwards, defenders, the two goalies, or within each of the first two power-play and penalty-kill units. The special teams controls use the English 5-on-4 and 4-on-5 layouts. Use names already on that unit. Full auto-fill is a planning suggestion and can include players unavailable on a unit. Leave unrelated slots empty. Blue Line checks visible names and pauses on unrecognized screens. Unassigned teammates may swap places.
- For a healthy scratch, mark the outgoing NHL skater Scratch, open Plan, choose the skater’s exact current even-strength slot, then select a healthy scratched replacement. Blue Line checks the outgoing name and the in-game substitution prompt. Injured replacements and goalie scratches are unsupported. Use a separate checkpoint for a roster move before deploying lines. Close previous trial windows before starting a new deployment.
- For a game-native transaction, review one move in Plan and choose Apply move in isolated game. Blue Line checks the confirmation and applies a send-down only when the screen explicitly says No Waivers. It selects Best Lines when a lineup repair is required. Both workflows use the English RC15 menus and create a new same-day checkpoint under Results. Open that checkpoint to continue. If recognition fails, inspect the isolated window and discard the trial or finish manually. Unsaved partial edits may remain in the trial. In Plan, review signed call-ups and demotions for experimental export. The export refuses file growth. If blocked, make the move in the trial instead.
- In Results, start and load a franchise, make changes in the game and choose Save File > Create New File without advancing. Import same-day edits checks team, date and completed games before archiving a child checkpoint. Open that checkpoint to continue.
- Match created players to unowned records in the same draft year and position. Bulk replacements change names, handedness and portrait visibility only. No new database records are created.
- Open a profile from the roster, dashboard, league, contracts or stats. Position-specific attributes come from the upstream editor. Unknown nationalities and unverified draft details are suppressed. Stored potential may differ from in-game scouting or age-adjusted labels. Career history outside the parsed season lines is unavailable.
- Statistics exposes individual team lines, with separate NHL and AHL filters. Rates and goalie wins follow nhl27_stats.derive. NHL team splits use regular-season results without shootout deciding goals in GF/GA.
- Salary cap shows signed contracts and projects current annual salaries at a flat rate. The estimate follows nhl27_payroll.contribution with the saved league minimum plus $375,000 of one-way relief. Unadjusted room excludes retention, buyouts, daily accrual, extensions and future cap changes. It cannot certify compliance. The raw stored payroll can be prorated in season and is not used as annual spend.

## Photos and navigation
Use Ctrl+K to find a player on any page. Photos links one local folder. Use unique full names (accent-insensitive) or positive enabled portrait IDs, for example Tim Stutzle.jpg or 20377.png on the tested October checkpoint. Matching uses direct children only. Relink or reload to rescan. PNG and JPEG files up to 12 MB are supported. A profile override stores a resized PNG in Electron userData/local-photos. Reset photo removes that override. Unlink folder forgets the folder without deleting the originals. No photos are packaged or included in JSON.

## Optional roster copy
Results monitors both save files. Reload to compare completed games after saving in NHL 27.

Development trials require a configured Faceoff RC15 installation, local game, Profile0, PowerShell 7 (pwsh), py with Pillow, and tesseract on PATH. One trial uses roughly 1.1 GB for its isolated emulator, cache and saves. Trials remain under trials/ after the game exits.

1. Choose Results → Open roster copy in Faceoff. This launches a separate game session.
2. Load the copied franchise and make roster changes without advancing the date.
3. Choose Save File → Create New File in the isolated window.
4. Click Import same-day edits to verify the date and team and archive a checkpoint.

The installed build supports KYTY_INPUT_PIPE and KYTY_INPUT_FILE. Its shot command returns unsupported, so the app uses PrintWindow. No direct franchise API was found. The isolated test produced different outcomes across two runs. The manual workflow leaves decisions to you. Auto mode is described below.

- https://github.com/MatusRiedl/nhl27-pc-faceoff/blob/HEAD/src/graphics/presentation/window/inputPipe.cpp
- https://github.com/MatusRiedl/nhl27-pc-faceoff/blob/HEAD/src/graphics/presentation/window/hostInput.cpp

Run node --test media.test.cjs for filename matching and save pair changes. The media test mocks the native image decoder. The October Electron check verifies the roster preview and 14 finished Ottawa games.

## Player editor
Open a profile, choose Edit player, change fields and select Review changes. Overwrite keeps the profile open and refreshes it from the verified slot. Export creates a separate copy. Cancel keeps pending values available for revision. Each export uses a new timestamped job under Electron userData/exports containing the original paired backup under the slot, the edited pair, upstream verification and an audit file. Use only successfully verified output. Failed jobs named pending are not import candidates. Use Results → Apply latest export with the game closed to commit the reviewed pair to the selected manual slot.

- A one-use review ticket binds the exact edits to the player and source hash. Duplicate checks, source rechecks, upstream compression and CRC verification are retained. Expansion is refused except for a single assigned-number edit on an 11-frame layout with a verified INDEX and under 4096 bytes of growth. A separate full read of the output validates the actual field values and slot identity.
- Attributes use the upstream base, growth and shown-overall logic. For relevant skater edits an unidentified growth row blocks export. In-game ratings may be recalculated. Preferred number is not the authoritative roster number.
- Editable groups depend on player and verified layout. Salary changes require a verified payroll team. Role changes, contract terms and contract type are experimental. A health action clears the upstream injury fields together. No free-form career, trade, roster ownership, or draft edits are exposed.
- Experimental equipment is limited to recognized 11-frame skater saves with matching adjacent record strides and known values. Jersey tuck at record-relative 0x300 uses 0/1/2 (none/left/right), and shoulder pads at 0x358 use 0/1 (small/big). Verified using controlled changes and an in-game reload on one Ottawa skater. No assumption of coverage for other layouts. Helmet field 0x31C supports Bauer RE-AKT 155 (32) and CCM FitLite (23). The latter reloaded on Tim Stützle in an isolated November 2 trial. Other equipment is locked.

## Local progression and GM planning

Results keeps verified checkpoints under the app data folder. Each includes DATA, INDEX, NAME and sce_sys. Opening a checkpoint verifies the file hashes and reimports the saved franchise. Existing histories remain available.

GM plans and readiness are local to each checkpoint. Online clubs use a separate board. No automatic plan application or native ownership transfer is included.

## Game portraits

Photos > Scan game media reads the configured local Faceoff installation with py and Pillow. The reader matches named player portrait resources to adjacent BC3 chunks by stored digest in package 00 archives 06 through 10. It supports the observed 512 by 340 format. It caches local PNGs under userData/local-photos/game. Individual selections and linked photos take priority. Unlink affects the linked folder only. No game assets are distributed. The separate licensed head texture path for Tim Stutzle was observed in package 05 archive 02. A 3D model viewer is still unimplemented.


## Studio

Ratings supports up to 50 skaters in one reviewed export. A changed source or unresolved growth record blocks the copy. Use stable checkpoints. The backend reopens exports and verifies the pending fields. In-game recalculation remains possible.

Draft classes are local ranked boards. Year-specific JSON files can be shared and reimported. Repeated IDs are skipped. Adapt a created prospect only by explicitly choosing an existing player of the same position and reviewing the copy. That operation preserves record identity, team, draft history, ratings and contracts unless further supported fields are edited. It does not insert database rows or grant draft eligibility.

## Media

Scan game media decodes supported portrait and medium crest chunks and generates previews for loose images, including DDS. The gallery uses cached local files. Club labels use the save's matching stock art and render IDs. A missing or custom mapping stays blank. Unsupported packed textures and 3D meshes are not rendered. Media and local settings are outside the source distribution.

## Rebuilding and checking setup

Build on Windows x64 with the CPython 3.12 directory layout, a populated .venv, .NET Framework 4.x compiler and the English Tesseract model under Program Files/Tesseract-OCR/tessdata. From Companion run the following commands after installing development dependencies.

    npm run build
    uv pip install --python .venv/Scripts/python.exe --target release/extra --only-binary :all: pillow==13.0.0 tesserocr==2.13.0
    .venv/Scripts/python.exe package_windows.py

The unsigned installer is release/Blue-Line-Setup.exe. The build also exercises payload extraction in release/Verification without writing a Start menu shortcut. The verified directory is recorded in release/verified.txt. The installer is a local build for testing. Review third-party notices before distribution.

The two-renderer developer smoke test uses the configured October BeAGM8 sample as host and a separate local guest. Run node_modules/.bin/electron.cmd peer-smoke.cjs --home --october after a frontend build. It verifies roster delivery, readiness blocking, depth chart and host instructions on this computer. A connection between unrelated networks was not tested.
