# User guide

This guide was moved out of the README. Parts of it describe older versions; check [the changelog](../CHANGELOG.md) when a control is missing.

## Everyday use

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
