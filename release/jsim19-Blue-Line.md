# jsim19 | Roster reconciliation, career reports and commissioner reliability

For the current branch, assignments and handoff instructions, use the [v1.4.0 continuation](jsim19-v1.4-Continuation.md). The batch below is historical.

## v1.3 batch on jsim19/roster-career-reconciliation

Fetch MichaelMTT/blue-line master directly and read the latest version of this file there. Confirm v1.2.0 (2b6e4e1) is an ancestor. PRs #6 through #9 are merged. Preserve unrelated work and use a new branch from updated master. Review ROADMAP.md, FRANCHISE_VERIFICATION.md, KNOWN_ISSUES.md and your progress notes. Work through the batch now. Move to independent tasks when game access is unavailable. Keep all real saves, game assets and credentials out of Git.

1. Test upgrading existing watchlists, line drafts, scouting boards, journal entries and commissioner histories. Preserve ambiguous records and provide explicit recovery.
2. Compare saved NHL and affiliate boards with a new snapshot. Show moved, duplicate, unavailable and injured players with named vacancies and a reversible repair preview.
3. Add a keyboard-accessible lineup review for both clubs, scratches, goalie coverage, special units and captain availability. Only show verified values.
4. Export a schema 1 test board using synthetic players. Exercise the independent lineup validator and document discrepancies for Michael. Keep native deployment outside your branch.
5. Use optional League.observedChanges from PR #7 to link inbox reports to players and show observed intervals. Avoid duplicate alerts when reloading the same revision.
6. Add local season summaries and a career timeline with explicit career selection. Preserve missing seasons and distinguish user notes from observed values.
7. Reconcile mock picks and scouting notes against a later class. Require confirmation on ambiguous prospects. Keep previously stored boards recoverable.
8. Extend trade comparison with post-move lineup gaps, unknown contract fields and dual-club roster summaries. Avoid inferred waiver clearance or retention.
9. Test two local commissioner profiles across a newer save revision. Retain past approvals, reject stale actions, allow new proposals after revision changes and guard duplicate imports.
10. Add a portable local planning backup with preview, schema validation, conflict resolution and cancel. Exclude saves, credentials, game media and local paths.
11. Exercise keyboard navigation, screen-reader labels, empty states and large lists at 1024 and 1344 pixels. Fix reproducible layout and performance defects.
12. Run the packaged regression checklist and document real versus fixture outcomes. Push groups of three tasks to one PR. If a dependency is blocked, continue the remaining work.

## Working agreement

Run this prompt in the private MichaelMTT/blue-line checkout. Read the handoff in docs/michael-progress.md if present and inspect current master, open PRs, tests and your existing branch. Resume unfinished work without resetting anyone's changes. Use the batch branch above for this push. Subsequent milestones get fresh topic branches. Work through the first incomplete items now. Keep independent items moving when a dependency is blocked.

Michael owns Studio.tsx, PlayerEditor.tsx, Native.tsx, SaveActions.tsx, all Python, game automation, packaging, updater, desktop.cjs and preload.cjs. jsim19 owns Hockey.tsx, Overview.tsx, Workspace.tsx, Online.tsx, media.cjs, media.test.cjs and franchise.css. Michael alone integrates main.tsx, shared types, navigation, dependencies, release files and shared docs. Put new code and tests in distinct feature files and notes in docs/michael-* or docs/jsim19-*. Stay within your files. For cross-boundary work, write down the component props, example JSON, units, missing values and expected errors in your notes. Build against fixtures while waiting. Michael wires new panels and adds optional API fields while preserving old consumers. Never present fixture data as real. Do not reformat unrelated code.

## Checkpoint before context or usage runs low

Run the checks below and review staged paths for private data. Commit focused changes and push your topic branch to your own private fork or authorized private origin. Never force push. Record branch, base, completed behavior, exact test results, unverified game behavior, requested interfaces and next reproducible step in your own progress file. Push that checkpoint too. Report any blocked pushes. No master pushes, tags, merges or publication.

## Acceptance and handoff

Run the repository checks from the project root. Use README.md to prepare dependencies if needed.

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
~~~

Check the dashboard and player profile at 1024 and 1344 pixels wide. Record package results in docs/jsim19-progress.md. Separate real Windows observations, fixture tests and blocked checks. Never commit saves, game media, credentials, local paths or generated installers.

Update the batch pull request for Michael to review. Include the reproduction, behavior changes, migration and rollback instructions, exact test counts and unresolved risks. If the checkout lacks push access, leave local commits and report the blocker. Do not push directly to master, merge the PR, change the app version or publish a release.
