# Michael | Roster eligibility, saves and native deployment

## v1.3 batch on michael/roster-eligibility

Fetch MichaelMTT/blue-line master directly and read the latest version of this file there. Confirm v1.2.0 (2b6e4e1) is an ancestor. PRs #6 through #9 are merged. Preserve unrelated work and use a new branch from updated master. Review ROADMAP.md, FRANCHISE_VERIFICATION.md, KNOWN_ISSUES.md and your progress notes. Work through the batch now. Move to independent tasks when game access is unavailable. Keep all real saves, game assets and credentials out of Git.

1. Reproduce the unmocked overwrite and restore test on a disposable manual slot. Verify salary, term and type separately in game, then as a batch after one day.
2. Replay the Halliday recall pair from docs/michael-progress.md. Compare healthy, injured, scratched and IR cases. Map waiver flags and seasonal limits with counterexamples. Preserve conservative review gates.
3. Test both clubs after an eligible recall and send-down. Check jersey collisions, payroll, protected lineup positions, backup integrity and stale revisions. Verify the independent validator against a real exported schema 1 board.
4. Validate NHL/AHL deployment for even strength, goalies, scratches and special units. Keep uncertain operations local. Document optional fields and errors for jsim19.
5. Probe compression refusals and derived overall changes on controlled fixtures. Keep unknown INDEX data and unverified gear writes protected.
6. Complete the Windows upgrade and recovery matrix below. Record game evidence separately from automated tests.

## Working agreement

Run this prompt in the private MichaelMTT/blue-line checkout. Read the handoff in docs/michael-progress.md if present and inspect current master, open PRs, tests and your existing branch. Resume unfinished work without resetting anyone's changes. Use the batch branch above for this push. Subsequent milestones get fresh topic branches. Work through the first incomplete items now. Keep independent items moving when a dependency is blocked.

Michael owns Studio.tsx, PlayerEditor.tsx, Native.tsx, SaveActions.tsx, all Python, game automation, packaging, updater, desktop.cjs and preload.cjs. jsim19 owns Hockey.tsx, Overview.tsx, Workspace.tsx, Online.tsx, media.cjs, media.test.cjs and franchise.css. Michael alone integrates main.tsx, shared types, navigation, dependencies, release files and shared docs. Put new code and tests in distinct feature files and notes in docs/michael-* or docs/jsim19-*. Stay within your files. For cross-boundary work, write down the component props, example JSON, units, missing values and expected errors in your notes. Build against fixtures while waiting. Michael wires new panels and adds optional API fields while preserving old consumers. Never present fixture data as real. Do not reformat unrelated code.

## Checkpoint before context or usage runs low

Run the checks below and review staged paths for private data. Commit focused changes and push your topic branch to your own private fork or authorized private origin. Never force push. Record branch, base, completed behavior, exact test results, unverified game behavior, requested interfaces and next reproducible step in your own progress file. Push that checkpoint too. Report any blocked pushes. No master pushes, tags, merges or publication.

## Regression checklist and test commands

The batch above takes priority. Verify existing work before changing it. Skip already proven items unless affected.

## 1. Prove the update path

1. Use a disposable Windows user or VM with a separate Blue Line profile. Do not replace Michael's normal shortcut, installation or data. Fetch the authentic v1.1.4 and v1.2.0 assets from the private repository. Verify the published SHA-256 digests. Use the offline checker from a matching checkout for each version.
2. Start v1.1.4 with authorized GitHub access. Confirm it offers v1.2.0, renders the correct notes and reports download progress. Cancel setup, check that the old build remains usable, then complete the upgrade and restart. Confirm the running version, no repeated update prompt, saved folder selections, checkpoints, backup list and custom portrait.
3. Test interruption, incorrect digest, offline startup, retry and cancellation on the v1.2.0 updater using a controlled transport. Never publish a fake version or run a tampered executable. Distinguish tests of the actual older updater from simulated tests of the newer one.
4. If no isolated Windows installation is available, complete the non-install tests, mark installation and restart blocked, and continue with the save work.

## 2. Prove the save path

Use a disposable full manual franchise slot copied to a separate configured save container. Preserve NAME and sce_sys with DATA and INDEX. Record hashes for every file and the original club, date and player values. Never point a write test at the live container.

- Change one verified player field. Cancel should preserve the draft and leave the slot unchanged. Export should create a verified copy with identical source hashes.
- With Faceoff and trial games closed, choose Overwrite. Verify the dated backup, unchanged metadata, new parsed values, automatic profile refresh, and exactly one current editor. Reopen the fields and check the new revision.
- In NHL 27 load that same disposable slot and confirm the edit. Close the game, restore through Results, and compare every file with the baseline. Repeat with a small skater batch and a host-reviewed proposal when fixtures are available.
- Exercise both interrupted rename stages in automated fixtures. A missing destination may recover from the verified prior tree. An existing valid destination must never be replaced during recovery. Check that a later game save, changed backup or mismatched path cannot be marked verified. Confirm open Faceoff and emulator processes block writes.

## Finish

Run the following in PowerShell from the repository root using the project environment. Follow README.md for dependencies.

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
~~~

Rebuild and smoke-test affected Windows code. Document expected versus observed results, build IDs, regression tests and remaining manual steps. Separate in-game observations from programmatic checks. Commit focused changes on your branch. Report commit IDs, failures and blockers to Michael. Do not merge, tag, publish or change repository permissions as part of this task.
