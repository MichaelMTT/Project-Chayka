# Blue Line v1.4.0 continuation for jsim19

## Prompt to paste into Codex

Read this file and `docs/jsim19-progress.md` in MichaelMTT/blue-line. Sync my private fork with upstream `master`, confirm the `v1.4.0` tag is an ancestor, and branch from the latest upstream commit as `jsim19/v14-franchise-reports`. Work through the batches below in order, skipping only items you can demonstrate are already covered. Test with disposable manual franchise copies. Push to my fork and open a PR against upstream master with reproduction steps, tests and remaining limits. Keep saves, game assets and credentials outside Git. Do not publish a release.

## 1. Verify the packaged workflows

- Upgrade from the prior installed release if available. Confirm existing plans, watchlists and portraits survive restart. Check first-run discovery on a second PC if available.
- Exercise NHL/AHL Overview, the fixed-space roster, drag-and-drop from an occupied slot to another slot and to an empty slot, keyboard swaps, and back navigation from the full profile.
- Check Statistics filters, preferred columns, and pagination at 1920×1080 and 3440×1440. Include one 125% scaling pass. Record viewport, franchise team, date, and exact save type for regressions.
- Exercise Results → game summary and Studio → Players, Teams, and Change Log. Verify that returning to a list keeps the user's filters when the save revision is unchanged.

## 2. Own these next features

- **Matchup reports.** Add an independent report component and tests for compact comparison of scoring leaders, recent form, and goalie samples. Use stored club, season and game-type identifiers. Handle ties, players traded mid-season, and missing samples.
- **AHL verification.** Compare affiliate player totals, goalie decisions and standings screens with the imported snapshot. Keep observations and sanitized fixtures in your notes. Send Michael any evidence supporting new parser fields. Do not use NHL calendar or standings data to fill AHL gaps.
- **Results validation.** Collect screenshots for a regulation game, overtime game and shootout. Record which team and player fields are visible in NHL 27 and which Blue Line can already read. Mock unavailable data explicitly in a separate report module. Coordinate its integration with Michael before changing the Results shell.
- **Scouting and career reports.** Add scouting shortlist comparisons and improve revision-aware career summaries. Keep stored prospect grades opt-in. Preserve local data and add tests for ambiguous identities, duplicate imports and stale snapshot comparisons.
- **Commissioner planning.** Test two distinct profiles across a new save revision. Improve local trade review with post-move lineup vacancies and estimates. Leave native trade deployment to Michael.

## 3. Avoid overlapping Michael's work

Michael owns the save reader, native writes, edit mode and Studio shell, shared navigation and styling, installer, and release integration. jsim19 owns report components, scouting, career history, local commissioner planning, and fixture-driven presentation tests. Put new components in their own files. Record shared interface changes in the PR and coordinate before editing `main.tsx`, `Workspace.tsx`, `Hockey.tsx`, `Studio.tsx`, or `franchise.css`.

The current reader supports final scores and finish type. Per-period and individual box scores, verified AHL schedules, forced trade writes, and xG or shot-attempt metrics all need verified inputs. Show unavailable values clearly.

## 4. Verify and hand off

- Run `npm.cmd run build`, `node --test *.test.cjs`, and `git diff --check`. Run the Python suite if the PR includes parser fixtures. Record skips and environments separately.
- Update `docs/jsim19-progress.md` with the branch, commit IDs, exact test results, reproduction steps, and what is ready for Michael to integrate.
- Push the topic branch and open the PR. Include what you confirmed directly in NHL 27 and which checks used synthetic or companion-only data.
