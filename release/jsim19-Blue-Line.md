# jsim19 | Blue Line development roadmap

## Next push after integration 18206cb

Treat this file as an instruction to implement the full batch below now. Start by checking remotes, status, open work and docs/jsim19-progress.md. Fetch MichaelMTT/blue-line master from the canonical repository even when origin is a fork. Verify it contains 18206cb and read the latest copy of this prompt there. Start or resume jsim19/organization-planning from that updated base, preserving unrelated edits. Do not continue the old merged branch.

Work through all six packages in order. Commit and push tested increments. If one requires unavailable Windows, game or account access, record the exact missing evidence and continue with the remaining packages. Do not stop after planning or the first feature. Before the limit, push a clean checkpoint and update your handoff with completed, partial and pending items, test commands, results and next action. Deliver one reviewable PR against MichaelMTT/blue-line master. Do not merge or publish.

1. **Organization depth.** Add an accessible organization panel within Hockey.tsx. Group signed NHL and affiliate skaters, goalies, unsigned rights and unresolved records. Use verified affiliate links only. Add position, handedness, health and contract filters, sortable depth, counts and profile links. Reconcile totals against imported records. Avoid double counting loans or traded players.
2. **Line planner.** Extend existing planning controls. Support separate NHL and AHL forward lines, pairs, starting and backup goalies, scratches, power play, penalty kill, 3-on-3 and extra attacker where supported. Add keyboard assignment, swap, clear, undo, reset and an explainable best-lines proposal. Never silently overwrite a manual assignment. Permit repeated special-team usage, flag duplicate even-strength players, injuries, missing positions and stale rosters.
3. **Plan persistence.** Persist named local drafts with explicit career selection. Reuse verified identity rules. Detect missing players and revision changes, show before/after differences, require reconciliation and preserve the prior draft. Add JSON plan export and schema-validated import with size limits. Never invoke a native writer from these new views.
4. **Roster alerts and finances.** Add an Overview.tsx summary of lineup gaps, injury returns, expiring contracts and estimated commitments for three seasons. Link to affected players. Show the calculation basis, missing-data count and currency units. Only show waiver, captain and clause indicators backed by data. Keep estimates distinct from game values.
5. **Trade workspace.** Implement local two-club asset comparison, roster counts and cap deltas using supported player data. Include verified picks when available. Flag duplicate ownership and unavailable retention inputs. Do not invent acceptance odds. Provide a draft summary and reset.
6. **Acceptance.** Cover both leagues, empty affiliates, traded players, duplicate names, stale drafts, corrupted imports and missing salary data. Test keyboard use and layouts at 1024 and 1344 pixels. Recheck watchlist migration and portrait fallback from PR #5. Document any missing fields in docs/jsim19-progress.md. Keep all new panels reachable through your existing screens.

## Working agreement

Run this prompt in the private MichaelMTT/blue-line checkout. Read the handoff in docs/michael-progress.md if present and inspect current master, open PRs, tests and your existing branch. Resume unfinished work without resetting anyone's changes. Use the batch branch above for this push. Subsequent milestones get fresh topic branches. Work through the first incomplete items now. Keep independent items moving when a dependency is blocked.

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

## Earlier milestone regression checklist and test commands

The batch above takes priority. Verify existing work before changing it. Skip already proven items unless affected.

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
