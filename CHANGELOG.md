# Unreleased

- Detect the latest franchise, show team artwork and separate preseason results from regular standings. Added player sections, scoring leaders and a local watchlist.
- Index local artwork on franchise open. Preview, crop, save and reset custom portraits in Blue Line only.
- Stream installer checks and reset invalid or stale download state. Added an offline release verification script.
- Recorded the [Windows verification matrix and open gates](FRANCHISE_VERIFICATION.md). Six edits survived an isolated in-game advance, save and restart.

# 1.1.3

Blue Line v1.1.3 for Windows includes jsim19's fixes from [#1](https://github.com/MichaelMTT/blue-line/pull/1) and [#2](https://github.com/MichaelMTT/blue-line/pull/2), plus the RC15 test findings in [#3](https://github.com/MichaelMTT/blue-line/pull/3).

## Save protection and recovery

- Blue Line blocks save replacement when Faceoff.exe or the RC15 emulator is running, or when it cannot verify the process list. Close both before choosing Overwrite.
- After an interrupted replacement, Blue Line can make a hidden backup available again under Results. It verifies the installed slot and original backup against the recorded hashes and revisions. It leaves an existing save untouched.
- Save folder discovery checks that the internal slot name matches the directory.

## Editor, portraits and updates

- The editor rejects direct changes to stored overall and duplicate pending jersey numbers for teammates.
- Empty player names no longer match unrelated portrait filenames.
- The updater rejects missing or invalid installer sizes before downloading.

## Installation

Use Settings > Check for updates, or run Blue-Line-Setup.exe. No uninstall is required. The installer is unsigned. Private updates require an authorized GitHub account.

## Verification and known limits

115 Python and 12 Node tests passed, along with the production build and packaged viewer check. RC15 tests showed that speed changes can leave overall and skating stars unchanged. Automatic recalculation remains unavailable. See [testing](https://github.com/MichaelMTT/blue-line/blob/v1.1.3/TESTING.md) and [known issues](https://github.com/MichaelMTT/blue-line/blob/v1.1.3/KNOWN_ISSUES.md).

# 1.1.2 • published

- Choose Overwrite, Export or Cancel after reviewing a player, batch, roster or host proposal. Overwrite backs up a manual slot and refreshes the open franchise automatically. Faceoff must be closed. Cancel keeps edits available.
- Results now opens with scores and reload status. Optional roster tools, history and GM planning are grouped below. The Settings page puts updates and folders above the aligned save list.
- Added pending counts, original values, discard confirmation and read-only overall. Hide import controls until a matching roster session exists. The earlier game-launching Advance Day feature remains removed.

# 1.1.1 • development build

- Removed Advance Day and Simulate and save. Play or simulate in NHL 27, save, then use Results → Reload results for the same slot. Choose a different slot in the picker if needed.
- Existing checkpoints remain accessible. Opening an isolated game is optional for roster work.
- Added private GitHub release checks every six hours and an update notice. Git for Windows credentials now work alongside GitHub CLI. Downloads require a matching SHA-256 digest and installation requires confirmation.
- Added slot metadata checks before roster launches and improved game menu recognition across team colors and letterboxed windows.

# 1.1.0 • published

- Resolve isolated emulator sessions by executable and controller ownership. Pause on uncertain input and retain validated checkpoints.
- Discover separate game, Faceoff and save locations. Scope cached media by installation.
- Inspect actual franchise slots and apply a reviewed export with backups, verification and recovery.
- Synchronize assigned numbers across the player and team records on supported saves. Add potential, accuracy and fighting regressions.
- Prepare authenticated private update checks and an on-demand Windows draft workflow.

This candidate is unsigned. See KNOWN_ISSUES.md before using it.
