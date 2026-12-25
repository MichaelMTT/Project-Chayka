# Watchlists, portraits and player details

## Windows observations

Tested the 1.1.4 source plus this branch in an isolated Electron harness using the installed 1.1.3 runtime, separate user data and a copy of BeAGM0. No writes to the live save or installation. No installer or in-game edits tested.

- At 1024 and 1344 CSS pixels the dashboard measured 946 and 1134 pixels internally. Profile widths were 951 and 1048. Each scroll width equaled its client width.
- Opened a profile, created a named list and followed a player. Both views showed the same selection and the dashboard showed one entry. Removed the player from the profile.
- The goalie showed the unavailable state. The skater showed Bauer RE-AKT 155, No tuck and Small shoulder pads. No live Elite Edges sample confirmed.
- Space opened Portrait. Dropped synthetic WebP, previewed and cropped it. Right Arrow changed zoom from 1.50 to 1.55. Saved and replaced the override, then reset to Game artwork. The existing canvas and upload checks require 512 × 340. The preview keeps the 12 MiB and 40 megapixel limits. An unsaved attribute change stayed dirty across Statistics, Abilities and gear, and Portrait. The test discarded the session without saving edits.
- One isolated cold auto scan took 53.799 s for 3,666 enabled IDs, 3,472 matches and 395 crests. Repeat auto check took 9.671 ms on the same installation. Missing previously found files are retried on auto scan. Use Scan game media for a full retry of unmatched IDs. Times are observations on one machine.

## Fixture checks

Run from the repository root with Node 24 and the prepared Python environment.

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

115 Python tests passed with one Starlette test client deprecation warning. 24 Node tests passed. TypeScript and Vite built successfully with nonfatal bundler warnings. Both diff checks passed.

- Reproduce the old collision by saving a v1 list in career A and loading career B with the same slot and controlled club. Both resolve the same legacy key. The fixtures now require explicit selection and confirmation before copying. Tests cover identity, renamed players, changed birth dates and IDs, missing and ambiguous players, moving slots and clubs, stale writes and malformed storage.
- Media fixtures cover accents, duplicate and empty names, missing or disabled IDs, unsupported files, offline folders, broken images, source priority, replacement, reset and cache retry. Simulated franchise switches interrupt a folder picker, upload and scan. These are controlled tests, not a live race with the game.
- Equipment fixtures exercise recognized and missing choices including experimental Elite Edges. Unknown values stay hidden.

## Migration and rollback

No verified stable career identifier is available. Each loaded snapshot starts without a selection. Choose New list for a replacement career, or select a named list and press Switch to resume. Rename does not change membership. Copy legacy appears for a readable nonempty v1 list in the original slot and club. Confirm only after checking which career it belonged to. The copy has its own name and leaves v1 intact. Unresolved entries remain stored. A user can intentionally select the same list across careers.

Portrait overrides remain local and shared across careers for matching player identities. Reset removes that player's current and legacy override files only. Back up custom photos before resetting. Linked originals and game artwork remain intact.

To roll back, return to the previous build with the same profile. It uses v1 and ignores blue-watch-v2. New lists stay local for a future upgrade. Rolling back code cannot restore a deleted override. No game save migration is required.
