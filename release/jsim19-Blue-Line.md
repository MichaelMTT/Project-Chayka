# jsim19 | Analytics, GM career and commissioner tools

## Start here after PR #8

Implement this entire batch. Fetch MichaelMTT/blue-line master directly, verify it includes 748864a and reread this file there even if your private fork is behind. Read docs/jsim19-progress.md. Create or resume jsim19/analytics-career-commissioner from updated upstream master. PRs #6 and #8 are complete. Preserve the current features and local data. Do not wait for PR #7.

## Next push in three independently testable groups

### A. Analytics and reports

1. Build a league analytics workspace reachable from Hockey.tsx. Separate regular season, playoffs and league levels when known. Add sortable skater and goalie leaderboards, minimum sample filters, per-game rates, save percentage and export of filtered results. Guard zero denominators and spreadsheet formulas.
2. Add side-by-side team reports for up to four clubs with standings, scoring and prevention rates, position depth, age, expiring deals and known commitments. Expose the sample and missing values behind each comparison.
3. Add position-aware player comparisons with up to four players, pinned selections, peer percentiles with ties and sample sizes. Never mix goalie and skater metrics. Include accessible tables alongside charts.
4. Create an upcoming opponent report from verified schedule data. Include venue, prior results, leading players, injuries and projected lineup gaps. Handle unknown dates, no scheduled opponent and preseason separately.

### B. GM career and draft follow-up

5. Build a local GM journal with explicit career selection, season summaries, manually recorded objectives, editable notes, timeline filters and portable export. Never silently reuse another career after a slot is replaced.
6. Add milestones and records for observed seasons. Distinguish imported totals, user entries and observed personal bests. No invented awards, draft outcomes or historical seasons. Show sample coverage and handle season resets.
7. Extend the GM inbox with configurable thresholds for milestones, cap estimates, expiring contracts and injury returns. Support snooze by simulation date, bulk actions, restore and stable deduplication. Preserve existing read states.
8. Add post-draft tracking. Reconcile board prospects against later imports, require confirmation on ambiguous and renamed records, preserve notes, compare mock position with known historical selections and surface undrafted or unresolved entries. Exercise PR #8's outstanding changed-class test.

### C. Local multiplayer planning

9. Build a local league setup in Online.tsx with named GMs, team assignments, vacant clubs and readiness. Support reassignment with confirmation and invalidate stale proposals. Label these as planning roles without authenticated permissions.
10. Add two-sided trade proposals from TradeDesk.tsx. Track draft, offered, countered, accepted, rejected and withdrawn states. Require both sides to approve the same revision. Clear old approvals on counteroffers and reject duplicate assets.
11. Build a local commissioner review queue and audit view. Show revision, asset ownership, conflicts, decision history and clear pending actions. Approval records a decision only. No network transport, game writes or simulation.
12. Add versioned proposal import/export with size and schema limits, dry-run diff, explicit confirmation, duplicate handling and stale-save warnings. Never include saves, credentials, local paths or media. Test two separate local profiles exchanging synthetic proposals.

## Integration and acceptance

Commit and push after A, B and C to the same branch. Open one PR to MichaelMTT/blue-line master and update it as you progress. Start with A and keep working through C. If a dependency is unavailable, document it and finish independent work. Before usage runs low, push a tested checkpoint and update docs/jsim19-progress.md with exact tests, remaining tasks, API requests and the next reproducible step.

Work in Hockey.tsx, Overview.tsx, Workspace.tsx, Online.tsx, TradeDesk.tsx, GMInbox.tsx, scouting components, scoped franchise.css and new dedicated model, view and test files. Keep main.tsx, Studio, save and contract code, Python, API types, dependencies, shared docs and release prompts with Michael. Michael owns the imported change log and Development screen. Use existing props and optional narrow local types for unavailable fields. Never depend on unmerged PR #7. No deployment, version bump or release.

Test keyboard use, empty states and 1024/1344 layouts after each group. Add model tests for season resets, rounding, missing data, reused slots, malformed imports, counters and conflicting proposals. Preserve watchlists, boards and draft migrations. Keep local plans distinct from verified game facts.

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

Update the batch pull request for Michael to review. Include the reproduction, behavior changes, migration and rollback instructions, exact test counts and unresolved risks. If the checkout lacks push access, leave local commits and report the blocker. Do not push directly to master, merge the PR, change the app version or publish a release.
