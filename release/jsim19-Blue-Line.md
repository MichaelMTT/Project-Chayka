# jsim19 | Scouting, draft planning and GM reports

## Start here

Implement the six packages below. PR #6 is merged into MichaelMTT/blue-line master at 7a63622. Leave jsim19/organization-planning closed. Preserve its organization depth, line boards, saved drafts, roster outlook and trade comparisons. Read docs/jsim19-progress.md for prior evidence.

Inspect git status, remotes and open PRs. Fetch the canonical MichaelMTT/blue-line master, even if origin is your fork. Read this prompt from that latest master and verify it contains 7a63622. Create or resume jsim19/scouting-draft-inbox on that base without discarding work. Push only to your own topic branch. Do not wait on Michael or require PR #7 to be merged.

## Next push

1. **Scouting centre.** Add a reachable scouting view in Hockey.tsx. Group imported players with a verified prospectYear by draft year. Filter by position, country, potential, handedness and age on the simulation date. Search accented names, sort with unknown ratings last and open existing profiles without losing filters. Include empty classes and a clear distinction between game values and personal assessments.
2. **Scouting assignments.** Create named local lists per explicitly selected career and class. Support assigned, watched, reviewed and passed states, notes, priority, due dates and a queue of overdue reviews. Preserve ambiguous and missing prospects for reconciliation on reload. Never automatically attach notes to a replacement career. Keep the existing watchlist recoverable.
3. **Draft board and comparisons.** Rank prospects by keyboard or pointer, pin favorites, compare up to four compatible skaters or goalies and highlight differences in shared ratings. Support undo, reset with confirmation and a prospect profile return path. Add validated, versioned JSON import/export for local boards. Reject duplicate identities, malformed keys, unknown schema versions and oversized files before replacing state. Preview differences and allow cancellation.
4. **Mock draft.** Use a manually supplied pick order and verified prospect pool. Support a pick, undo, next pick, best available, local resume and a results summary with unselected prospects. Prevent duplicate selections. Label the simulation as a local exercise. Keep real ownership, traded picks, lottery results and scouting accuracy unavailable unless backed by verified imported data.
5. **GM inbox.** Add an Overview.tsx inbox for due scouting assignments, injury and return records, expiring deals, lineup gaps and observed organization moves. Link each alert to its source. Deduplicate repeated imports, scope read and dismissed state to the chosen career and allow recovery. Distinguish a roster change from a confirmed transaction. Show dates only when supplied. Do not duplicate the Studio Development report in PR #7.
6. **Trade and organization reports.** Extend TradeDesk.tsx and RosterOutlook.tsx with position needs by club, before/after depth, expiring commitments and three-year salary differences for both sides. Include missing-value counts, calculation assumptions and links back to players. Preserve PR #6 trade drafts. Skip unverified clauses, retention, waiver status and acceptance probabilities. Add a post-trade lineup review showing vacancies without applying a transaction.

## Integration and acceptance

Keep new components and helpers in your own files. Mount them through Hockey.tsx and Overview.tsx. Michael owns main.tsx, Studio.tsx, ContractDesk.tsx, Development.tsx, Native.tsx, Python and the save interfaces. For additional inputs, document optional props, units, null behavior and fixture examples in docs/jsim19-progress.md. Do not modify the other contributor's branches, release prompts, shared dependencies or native writers.

Test each package as you go. Use fixtures for duplicate names, missing or reused IDs, empty and unknown classes, malformed imports, player movements, stale revisions, incomplete pay data and same-slot career replacement. Verify trade inverse deltas and undo after a resumed mock draft. Repeat PR #6's outstanding real roster change and keyboard checks where available. Test at 1024 and 1344 pixels, including keyboard navigation and accessible control labels. Use disposable saves only.

Commit and push tested increments. Continue independent work if a dependency is missing. Before context or credits run low, update docs/jsim19-progress.md with completed work, commands, observed results, unverified behavior, requested fields and the next reproducible task. Push the checkpoint and open one PR against MichaelMTT/blue-line master. No direct master updates, merges, version changes or releases.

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

Commit the changes to your topic branch, push that branch and open a pull request against MichaelMTT/blue-line master for Michael to review. Include the reproduction, behavior changes, migration and rollback instructions, exact test counts and unresolved risks. If the checkout lacks push access, leave local commits and report the blocker. Do not push directly to master, merge the PR, change the app version or publish a release.
