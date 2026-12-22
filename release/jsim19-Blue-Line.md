# jsim19 | Blue Line development roadmap

## Working agreement

Run this prompt in the private MichaelMTT/blue-line checkout. Read the handoff in docs/michael-progress.md if present and inspect current master, open PRs, tests and your existing branch. Resume unfinished work without resetting anyone's changes. Use one topic branch per milestone from updated upstream master after dependencies merge. Work through the first incomplete items now. Keep independent items moving when a dependency is blocked.

Michael owns Studio.tsx, PlayerEditor.tsx, Native.tsx, SaveActions.tsx, all Python, game automation, packaging, updater, desktop.cjs and preload.cjs. jsim19 owns Hockey.tsx, Overview.tsx, Workspace.tsx, Online.tsx, media.cjs, media.test.cjs and franchise.css. Michael alone integrates main.tsx, shared types, navigation, dependencies, release files and shared docs. Put new code and tests in distinct feature files and notes in docs/michael-* or docs/jsim19-*. Stay within your files. For cross-boundary work, write down the component props, example JSON, units, missing values and expected errors in your notes. Build against fixtures while waiting. Michael wires new panels and adds optional API fields while preserving old consumers. Never present fixture data as real. Do not reformat unrelated code.

## Parallel milestones

Treat versions as targets. Start each row with regression tests. Distinguish game-confirmed edits, estimates and local plans in every view. Keep simulation and play in NHL 27 with Results reload. Exclude hosted head-to-head and launch-driven Advance Day.

- **1.2** Complete the two reliability tasks below. Add accessible profile views for verified abilities and gear using available read data.
- **1.3** Build organization depth, NHL/AHL lineup, special teams, injury, captain and waiver indicators. Keep lineup proposals local pending verified deployment.
- **1.4** Build trade comparison, team needs, free agency and waiver views, contract timelines, clauses, retention and multi-year cap projections. Label estimates and show validation errors.
- **1.5** Create independent prospect comparison, scouting assignments, rankings, mock draft, lottery, pick history and draft class preview components. Give Michael integration props for Studio.
- **1.6** Build inbox alerts, progression graphs, breakout and milestone reports, team comparisons, GM objectives and career history, awards, records, draft outcomes and snapshot-based transaction timeline.
- **1.7** Build rules summaries and proposed settings panels from supported capabilities. Include unavailable states and confirmation previews.
- **1.8** Build GM selection, proposals, mutual trade review, commissioner queue, readiness, resync and audit views. Exercise rejected, duplicate and stale actions.
- **1.9** Check keyboard access, scaling, navigation, empty states, missing art, performance and multi-season histories. Supply reproducible integration scenarios.
- **2.0** Run acceptance scenarios from fresh and upgraded profiles. Document remaining visible limitations and migration steps.

## Checkpoint before context or usage runs low

Run the checks below and review staged paths for private data. Commit focused changes and push your topic branch to your own private fork or authorized private origin. Never force push. Record branch, base, completed behavior, exact test results, unverified game behavior, requested interfaces and next reproducible step in your own progress file. Push that checkpoint too. Report any blocked pushes. No master pushes, tags, merges or publication.

## Detailed first milestone and checks

## 1. Keep watchlists separate across careers

The current blue-watch-v1 key uses the slot and controlled team. A replacement franchise in the same slot with the same team can inherit a previous watchlist.

- Reproduce this with two disposable fixtures. Test how player IDs, dates of birth, names and slot changes affect matching.
- Inspect available franchise identifiers. Use a stable career identity only if verified across reloads, edits and later save dates. A changing file digest, current date or roster hash is unsuitable as a permanent career identifier.
- If the data cannot distinguish careers reliably, add an explicit local watchlist selector with New list, Rename and Switch. Explain when the user needs to choose a list. Keep old lists recoverable and require explicit confirmation to associate ambiguous legacy entries.
- Test adding, removing, reopening, switching teams, reused slots, missing players and malformed local data. Ensure the dashboard and profile agree. Do not silently merge or erase lists. Never write watchlist data into game saves.

## 2. Make portrait selection predictable

- Verify custom portrait, linked folder, game artwork and initials fallback order. Make the active source visible in the portrait panel. Reset should remove only the Blue Line override and restore the next valid source.
- Test duplicate names, accents, empty names, missing or disabled IDs, unavailable folders, broken files and unsupported images. Test switching franchises during a scan or an upload. A late response must never put the wrong face on a player.
- Check portrait preview, crop, save, replace and reset with synthetic local images. Preserve the existing 512 by 340 output and validation limits. Confirm keyboard access and that switching profile sections preserves pending player edits.
- Confirm repeated scans reuse the installation cache and missing entries can be retried. Record cold and warm scan times if local game assets are available. Use fixtures otherwise. No game texture writes or redistribution of artwork.

## Acceptance and handoff

Run the repository checks from the project root. Use README.md to prepare dependencies if needed.

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
~~~

Check the dashboard and player profile at 1024 and 1344 pixels wide. Add focused tests for both workstreams and record results in docs/watchlist-portraits.md. Separate real Windows observations, fixture tests and blocked checks. Never commit saves, game media, credentials, local paths or generated installers.

Commit the changes to your topic branch, push that branch and open a pull request against MichaelMTT/blue-line master for Michael to review. Include the reproduction, behavior changes, migration and rollback instructions, exact test counts and unresolved risks. If the checkout lacks push access, leave local commits and report the blocker. Do not push directly to master, merge the PR, change the app version or publish a release.
