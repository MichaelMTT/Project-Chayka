# Michael | Save fidelity and franchise history

## Next push after PR #8

Resume michael/native-roster-validation on PR #7. Fetch MichaelMTT/blue-line master, confirm 748864a and review docs/michael-progress.md on the PR branch. Preserve the simulation checkout and jsim19's branch. Test combined changes using an isolated tree without merging either development PR into master.

1. Build a read-only change log in Studio for consecutive imports. Show observed club changes, salary, remaining years, contract type, injury and recovery records. Match unique IDs, names and birth dates, handle moved offsets and ambiguous identities, preserve repeated imports and skip rewinds. Do not infer trade terms or claim same-slot continuity.
2. Add player, team and event filters, before/after details, observation dates and missing-data explanations. Keep the existing Development tab and expose optional typed events for later inbox integration. Document the interface for jsim19.
3. Test contract changes on disposable exports, check unrelated players and roster identity, inspect term/type persistence, test rollback and reject stale or mixed requests. Keep uncertain changes review-only. Run the desktop smoke and real process checks when possible.
4. Compare registered, injured and eligible counts across paired captures. Investigate IR and waiver fields. Keep unverified exceptions disabled. Test both sides of a move and saved lineup validation against actual draft JSON where available.
5. Inventory pick ownership, annual clauses, retention and trade assets. Give jsim19 explicit unavailable states. Implement only verified reads and use synthetic tests for trade validations. Avoid speculative writes.
6. Recheck compression refusal and supported exports, investigate derived overall and gear layouts and complete the outstanding Windows and game verification below as isolation allows.

Push tested increments to the existing PR. Record results and next steps in docs/michael-progress.md. No merge, release or version bump. jsim19 owns analytics, local career journals, scouting follow-up, GM inbox and local commissioner UX. Keep all changes out of his screens.

## Working agreement

Run this prompt in the private MichaelMTT/blue-line checkout. Read the handoff in docs/michael-progress.md if present and inspect current master, open PRs, tests and your existing branch. Resume unfinished work without resetting anyone's changes. Use the batch branch above for this push. Subsequent milestones get fresh topic branches. Work through the first incomplete items now. Keep independent items moving when a dependency is blocked.

Michael owns Studio.tsx, PlayerEditor.tsx, Native.tsx, SaveActions.tsx, all Python, game automation, packaging, updater, desktop.cjs and preload.cjs. jsim19 owns Hockey.tsx, Overview.tsx, Workspace.tsx, Online.tsx, media.cjs, media.test.cjs and franchise.css. Michael alone integrates main.tsx, shared types, navigation, dependencies, release files and shared docs. Put new code and tests in distinct feature files and notes in docs/michael-* or docs/jsim19-*. Stay within your files. For cross-boundary work, write down the component props, example JSON, units, missing values and expected errors in your notes. Build against fixtures while waiting. Michael wires new panels and adds optional API fields while preserving old consumers. Never present fixture data as real. Do not reformat unrelated code.

## Parallel milestones

Treat versions as targets. Start each row with regression tests. Distinguish game-confirmed edits, estimates and local plans in every view. Keep simulation and play in NHL 27 with Results reload. Exclude hosted head-to-head and launch-driven Advance Day.

- **1.2** Finish the Windows and recovery checks below. Add spreadsheet ratings round trips. Investigate overall, growth and trade value with controlled reloads. Keep unverified derived writes disabled. Map abilities, tiers, potential, tendencies, archetypes, gear, appearance and faces.
- **1.3** Implement validated organization moves, call-ups, send-downs, IR, scratches, captains, NHL/AHL lines, goalies and special teams. Verify team switching separately. Return eligibility and rejection reasons.
- **1.4** Handle trades with picks, multiple assets and retention, AI decisions, free agents, releases, buyouts, extensions, salary schedules, annual clauses and waiver eligibility/claims. Verify both organizations and cap totals.
- **1.5** Prove unique player allocation, cloning and templates, draft class generation and import/export, pick ownership, lottery and future draft data. Validate references before enabling writes.
- **1.6** Expose stable identity, snapshot deltas, injuries, results, historical stats and cap inputs. Mark inferred transactions and missing dates explicitly.
- **1.7** Research saved cap limits, contracts, trade, waiver, draft, difficulty, injury, progression, retirement, relocation and league settings. Only expose verified reversible writes.
- **1.8** Implement commissioner validation, two-party trade approval, revision checks, atomic application, rollback and audit history. Reject stale or unauthorized changes.
- **1.9** Test clean and upgrade installs, offline/update recovery, complete seasons, offseason, draft and multiple seasons on disposable copies. Integrate approved UI panels.
- **2.0** Review evidence and release blockers. Require persisted edits, restore parity and end-to-end season validation before recommending release.

## Checkpoint before context or usage runs low

Run the checks below and review staged paths for private data. Commit focused changes and push your topic branch to your own private fork or authorized private origin. Never force push. Record branch, base, completed behavior, exact test results, unverified game behavior, requested interfaces and next reproducible step in your own progress file. Push that checkpoint too. Report any blocked pushes. No master pushes, tags, merges or publication.

## Earlier milestone regression checklist and test commands

The batch above takes priority. Verify existing work before changing it. Skip already proven items unless affected.

## 1. Prove the update path

1. Use a disposable Windows user or VM with a separate Blue Line profile. Do not replace Michael's normal shortcut, installation or data. Fetch the authentic v1.1.3 and v1.1.4 assets from the private repository. Verify the published SHA-256 digests. Use the offline checker from a matching checkout for each version.
2. Start v1.1.3 with authorized GitHub access. Confirm it offers v1.1.4, renders the correct notes and reports download progress. Cancel setup, check that the old build remains usable, then complete the upgrade and restart. Confirm the running version, no repeated update prompt, saved folder selections, checkpoints, backup list and custom portrait.
3. Test interruption, incorrect digest, offline startup, retry and cancellation on the v1.1.4 updater using a controlled transport. Never publish a fake version or run a tampered executable. Distinguish tests of the actual older updater from simulated tests of the newer one.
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
