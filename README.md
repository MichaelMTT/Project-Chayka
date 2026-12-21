# Blue Line · Windows franchise companion

## Using the 1.1 development build

1. Open Settings and verify three independent locations. Faceoff contains builds/rc15, the game contains eboot.bin and Data, and the save container directly contains Profile0 and BeAGM folders. Change the folders independently for portable or secondary-drive setups. Inspect a slot to populate its verified card. Refresh to discover changes.
2. To commit a reviewed player edit, open the **active manual slot**, export a verified copy, close all game and trial processes and open Results → Apply latest export. Check the slot and export ID. The confirmation writes the current session’s latest export only. Wait for verification before starting Faceoff. Restart and use Franchise → Load. Continue may select another slot. Do not rename slot folders.
3. To undo, open the same slot and select Results → View backups. Choose a UTC backup, confirm, and restart the game. A restore also creates a backup. Backups are local under the app data folder in slot-backups. Never start the game during a write.
4. Simulation and roster deployments stay separate. Use Results → Check connection to probe an isolated session. Simulate and save validates and archives the next day. If the process dies after input, import its saved result or start a fresh trial from the last verified checkpoint. The app does not install trial checkpoints over active slots.
5. Private updates require authenticated GitHub CLI in Program Files with read access to MichaelMTT/blue-line. Startup checks for published stable releases. Settings checks manually and shows notes and download progress. The installer is unsigned. Confirm the installer and choose Open to restart. Existing builds and app data remain available if the update fails. The manual GitHub Actions workflow creates drafts only. Review TESTING.md and KNOWN_ISSUES.md before publishing.

## Windows desktop installation

Blue-Line-Setup.exe is an unsigned x64 Windows per-user installer. Extracting the setup payload and running the installed app does not require npm, Python, PowerShell 7 or a system Tesseract installation. Use the Start menu shortcut Blue Line. The game and RC15 emulator remain separate. The bundled app uses Windows PowerShell and requires local scripts to be allowed. Each setup build installs to its own folder under LocalAppData/Programs/Blue Line. Checkpoints remain in Electron userData. For development use the source instructions below.

## Peer GM sessions

1. Open the franchise on the host. In Online choose the club and create a unique invitation for that GM. A pending invitation reserves the team and blocks simulation. Send the invitation privately. Network addresses can be included.
2. The guest opens Join online league without a save, pastes the invitation and shares the generated response privately with the host. The host checks the sender and accepts the response. No account service is used. Invitations and responses are for a single connection.
3. With no ICE server, peers need a direct route, typically a LAN or VPN. For other networks configure your own STUN or TURN service on both ends before generating codes. Network policies may require a relay. Never share relay passwords in chat.
4. The guest sees only their assigned club's roster and can set a 20-player depth chart, propose a speed change and send instructions. The host validates the roster and save version before receiving plans. The host can review a proposal and export a separate copy. Depth charts are plans and do not rewrite the game's lines.
5. Host simulation is one day per turn. All invited clubs must be ready. Release a disconnected club before continuing. Automatic daily imports refresh the roster and clear readiness. Opening another save closes host connections. The host keeps the full save. Guest sessions do not change the native game GM.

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

## Emulator-assisted trial
Results monitors SHA-256 of both files in the open slot every five seconds. Advance manually in NHL 27, save to that slot and wait for saving to finish. Reload to run full validation. Newly completed games are highlighted against the previous distinct in-session snapshot on refresh, with matching team, year, slot and nondecreasing date. Opening another slot starts a new comparison. A changed hash alone cannot prove that saving is finished.

Development trials require a configured Faceoff RC15 installation, local game, Profile0, PowerShell 7 (pwsh), py with Pillow, and tesseract on PATH. One trial uses roughly 1.1 GB for its isolated emulator, cache and saves. Trials remain under trials/ after the game exits.

1. Open the original CrossCrease slot or a verified checkpoint. In Results choose Manual start for the manual workflow. A new emulator launches with copies of the selected slot and Profile0 in its own working directory.
2. Load the copied franchise inside the test emulator. Highlight Advance Day without selecting it. Switch back to Blue Line and click Advance one day. The helper checks the session process, captures only its client window, uses OCR and highlight checks, and sends Cross once to the trial pipe. This is an experimental English UI workflow. Unsupported layouts may be refused.
3. Handle waiver, lineup and other prompts inside the trial. Verify the new date. Use Save File and choose Create New File once. Wait for save completion. Do not use the live emulator for this step.
4. Import test results in Blue Line. The new manual slot is read separately. The app checks team, internal slot and exactly one calendar day before reporting new games and writing trial-results.json to the trial directory. It does not merge the trial into the original. Open the new checkpoint in Results. To continue in the running emulator, highlight Advance Day again, send the next advance and save into another new manual slot. After closing Faceoff or filling manual slots, start another isolated session from any checkpoint. Close the test emulator when finished. Trial controls retain the session until Blue Line exits or another trial starts.

The installed build supports KYTY_INPUT_PIPE and KYTY_INPUT_FILE. Its shot command returns unsupported, so the app uses PrintWindow. No direct franchise API was found. The isolated test produced different outcomes across two runs. The manual workflow leaves decisions to you. Auto mode is described below.

- https://github.com/MatusRiedl/nhl27-pc-faceoff/blob/HEAD/src/graphics/presentation/window/inputPipe.cpp
- https://github.com/MatusRiedl/nhl27-pc-faceoff/blob/HEAD/src/graphics/presentation/window/hostInput.cpp

Run node --test media.test.cjs for filename matching and save pair changes. The media test mocks the native image decoder. The October Electron check verifies the roster preview and 14 finished Ottawa games.

## Player editor
Open a profile, choose Edit a copy, change fields, review and export. The current profile always reflects the loaded source. Reload an exported slot manually to make further edits. Each export uses a new timestamped job under Electron userData/exports containing the original paired backup under the slot, the edited pair, upstream verification and an audit file. Use only successfully verified output. Failed jobs named pending are not import candidates. Use Results → Apply latest export with the game closed to commit the reviewed pair to the selected manual slot.

- A one-use review ticket binds the exact edits to the player and source hash. Duplicate checks, source rechecks, upstream compression and CRC verification are retained. Expansion is refused except for a single assigned-number edit on an 11-frame layout with a verified INDEX and under 4096 bytes of growth. A separate full read of the output validates the actual field values and slot identity.
- Attributes use the upstream base, growth and shown-overall logic. For relevant skater edits an unidentified growth row blocks export. In-game ratings may be recalculated. Preferred number is not the authoritative roster number.
- Editable groups depend on player and verified layout. Salary changes require a verified payroll team. Role changes, contract terms and contract type are experimental. A health action clears the upstream injury fields together. No free-form career, trade, roster ownership, or draft edits are exposed.
- Experimental equipment is limited to recognized 11-frame skater saves with matching adjacent record strides and known values. Jersey tuck at record-relative 0x300 uses 0/1/2 (none/left/right), and shoulder pads at 0x358 use 0/1 (small/big). Verified using controlled changes and an in-game reload on one Ottawa skater. No assumption of coverage for other layouts. Helmet field 0x31C supports Bauer RE-AKT 155 (32) and CCM FitLite (23). The latter reloaded on Tim Stützle in an isolated November 2 trial. Other equipment is locked.

## Local progression and GM planning

The Results page archives DATA, INDEX, NAME and sce_sys in the Electron userData checkpoints folder. The two game files identify each checkpoint. A parent ID links the result to its start. Reopening checks the hashes and performs a full import. A result must keep the team and previous scores and advance one calendar day. The displayed score belongs to the day just played. Two isolated October 22 simulations ended at October 23 with different results. The repeated-day session logic has automated coverage using a simulated transport. The RC15 test advanced October 22 through November 2 in eleven verified steps with pauses during recognition development. The last two days ran consecutively from one button press.

GM assignments share a local browser profile across one checkpoint family. Plans and readiness are per checkpoint. This is a single-computer coordination tool. Readiness controls the Results button only. The Online page is separate from the local GM board. No automatic plan application or change of native team ownership is included. The verified save reader resolves one NHL club and one affiliate.

## Game portraits

Photos > Scan game media reads the configured local Faceoff installation with py and Pillow. The reader matches named player portrait resources to adjacent BC3 chunks by stored digest in package 00 archives 06 through 10. It supports the observed 512 by 340 format. It caches local PNGs under userData/local-photos/game. Individual selections and linked photos take priority. Unlink affects the linked folder only. No game assets are distributed. The separate licensed head texture path for Tim Stutzle was observed in package 05 archive 02. A 3D model viewer is still unimplemented.


## Automatic day progression

1. In Settings select the directory containing Data and eboot.bin, then the parent of the BeAGM slots and Profile0. Choose the Faceoff root containing builds/rc15. For a different PC use a local checkout outside the installation and save folders. Do not transfer Electron caches, checkpoints, trial folders or game files with the code.
2. Choose Start and load franchise to automatically launch the isolated emulator and stop at Advance Day. Simulate and save can launch and load a fresh session directly. Manual start is available as a fallback. Leave the isolated game running on the English franchise hub.
3. Select up to 11 days in a fresh trial or pick a stop date. Next game selects the game date and leaves that day unplayed. The optional injury stop runs after each verified daily import. Choose policies before pressing Simulate and save. Recognized waiver and trade offers default to Decline. Recognized roster prompts default to Best Lines. Either category can pause for manual decisions. The recognition helper checks selected text and highlight before confirmation. Unexpected menus stop the attempt. Resolve the prompt and return to Advance Day before resuming. The pending day counts toward the new run. If you already created a new manual save, use Import test results instead.
4. Blue Line checks prior scores, date and team, archives the new manual file and reloads its verified copy before continuing. Use Stop after this day to finish the current import. With GMs assigned, turns last one day. Once manual slots fill, close Faceoff and start a new trial from the latest checkpoint. An emulator exit or app restart ends the session.
5. If OCR stalls, inspect auto.jpg and actions.log in the isolated trial. These contain local franchise data. Never point automation at the live emulator.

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
