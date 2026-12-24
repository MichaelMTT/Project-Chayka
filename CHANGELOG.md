## Blue Line v2.0.0

- Fixed trades and line changes being refused on some manual saves. Blue Line now rewrites the save in one piece when a change does not fit. All five edit types exported from all nine test saves.
- Removed the advice to save to another manual slot, which often did not help.
- Made exports faster. A line change that took 58 seconds now takes about 12. Trades take about 15 to 25. A refusal that took over 3 minutes is now a finished export in about 10 seconds.
- Refusals now give the real reason.
- Export shows progress while it builds and checks the copy.
- Potential is labeled "Stored potential", because NHL 27 can show a different label for players aged 27 or older.
- Tools are marked "Plan" or "Changes your save".
- Added effects for the remaining X-Factors.
- Went over the design of every screen. All tabs now fit in narrower windows, Statistics has one filter bar, and corners, lines, labels and selected rows match across the app.
- Added animation that follows what you do. The selected tab slides, pages move in the direction you go, players move when you swap lines or build a trade, and a player's photo carries into their profile. The matchup banner plays once when you open a franchise. All of it turns off when Windows animation effects are off.
- Rebuilt Roster as a depth chart with a full list. It covers send-downs and call-ups. Lines stay in Front office and salaries in Contracts.
- League now starts with a league picker and a wall of clubs. Pointing at a player shows their card, and clicking anywhere on the row opens the profile.
- Rebuilt Statistics with stat leaders, league filters and a Teams view with power play, penalty kill, shots and faceoffs.
- Added box scores to Results: goals and shots by period, power plays, faceoffs, penalties, three stars, the winning goal and goalies. Skater lines appear when you open a save before and after a game.
- Rebuilt the matchup report with projected lineups, ranked team comparisons, leaders and the season series.
- Drew a different jersey for each NHL club on player profiles.
- Player tables sort when you click a heading.
- Simplified the toolbar. The club record and date moved left, and Export JSON and Open franchise were removed from it.
- Closing a player profile returns you to where you were on the page.
- Start menu rows keep their layout while crests load.

## Blue Line v1.5.1

- Added Front office with trades, contract extensions, saved lines, the trading block and draft pick ownership.
- Trades move players, contracts and draft picks between clubs in the save. A trade needs at least one player. Blue Line estimates each asset's value and the other club's answer, checks cap room, contract limits, goalies and movement clauses, and lets you force a deal.
- Extension talks start from the asking price in your save. Replies are a Blue Line calculation.
- Contract editing now covers NMC, NTC and modified NTC clauses for each season.
- Added all three X-Factor slots with tiers and effects, and player morale, to the player editor.
- Saved lineup edits cover even strength, special teams, overtime, shootout and extra attackers.
- Replaced the landing page with a franchise save selector, and added a first-run setup for the game and save folders.
- Restyled the app in black with your club's color.
- Rebuilt Overview around a full-width matchup in both clubs' colors, one strip of recent and upcoming games, full division standings and your leading players.
- Rebuilt Game summary with a final-score panel, each club's season through that game, goal margins and the season series. Open it from any score on Overview.
- Used each club's own color for highlights across the app.
- Made saves load about three times faster. The save reader produces the same results.
- Kept crests and portraits in memory between pages and reloads, and shortened the first artwork scan.
- Reorganized the repository into standard folders and added pull request checks.

## Blue Line v1.4.2

- Redesigned the franchise workspaces with a top navigation bar, team colors, and denser layouts.
- Rebuilt Overview around the score ticker, upcoming matchup, standings, scoring leaders, fixtures, and watchlist. The club switch follows the NHL or AHL squad.
- Expanded player previews, team hubs, game summaries, and Studio navigation.
- Added jsim19's franchise testing report to the repository.

# 1.4.1

## Redesigned player cards

- Redesigned full player profiles with a consolidated layout, personalized home jerseys, color-coded overall ratings and expanded biographies.
- Added potential accuracy indicators and streamlined appearance and equipment controls into Edit Mode.

## Attributes and player statistics

- Grouped skater and goaltender attributes with color-coded ratings and skill radar charts on a 50–99 scale.
- Added season and season-type filters, statistics and team game results.
- Added experimental X-Factor detection with initial Elite Edges support.

## Matchup reports

- Added upcoming NHL matchup reports from Overview, including recent results, scoring leaders and goaltender appearances.
- Improved handling of tied leaders and traded players.

## Compatibility and testing

- Improved standard, ultrawide and scaled display layouts.
- Integrated PR #13 and PR #14. The release workflow runs automated tests before packaging.

## Known limitations

- Individual player game logs remain unavailable; supported game logs show team results.
- X-Factor detection is experimental. Exact potential accuracy is age-based.
- Jersey artwork is stylized. AHL schedules, detailed box scores and native forced trade writes remain unverified.

# 1.4.0

- Redesigned Overview, Roster, League, Statistics, Contracts, Results and Studio for 16:9 and ultrawide layouts. Added in-app profile and tool pages.
- Added a dedicated AHL Overview, NHL matchup comparisons with scoring leaders, stable lineup previews, and drag-and-drop for local line drafts.
- Added configurable statistics columns, position and handedness filters, per-60 rates, faceoff percentage and net takeaways.
- Added an inline attributes grid under Studio → Players. Edit mode in Settings enables supported franchise edits.
- Added clickable game summaries using verified final scores and finish type.
- Integrated jsim19’s goalie decision parsing, standings tiebreakers and v1.3 testing fixes.

AHL schedules, detailed box scores, and native forced trade writes remain unverified.

# 1.3.0

## Lineups and roster safety

- In Roster → Line boards, check both NHL and AHL lineups against your loaded save. Open a named draft to check its original revision. Editing or undoing a change clears stale results.
- Preview lineup repairs while keeping the original draft. Use Roster studio → Lineup check for an exported board.
- Blue Line blocks roster moves that would erase unknown player data. Complete flagged moves in game.

## Career history and local plans

- Compare career snapshots and record changes observed between saves. Same-day entries are deduplicated.
- Preview local planning backups and resolve conflicts before importing. Review past commissioner approvals and undo prospect links.

## Testing this build

Install Blue-Line-Setup.exe or use Check for updates. Use a disposable franchise copy for write tests. Close Faceoff before overwriting or restoring a slot.

Lineup checks are read-only. Contract exports passed file verification. In-game persistence after advancing a day and the full Windows upgrade and restart still need confirmation. The interrupted backup journal issue remains open.

# 1.2.0

## Franchise management

- Edit skater ratings from a spreadsheet and review salary, remaining term and contract type changes across one signed NHL roster. Compare projected commitments for three seasons.
- See observed ratings, contract, club and injury changes after reloading the same franchise slot.
- Review both clubs' roster counts, injury records and jersey assignments. Uncertain eligibility keeps moves in review.

## Scouting, reports and league planning

- Organize NHL and affiliate lines, compare clubs and players, track scouting assignments and run local mock drafts.
- Use the GM journal, inbox, league analytics, opponent reports and local trade workspace.
- Exchange proposal files, counter offers and record commissioner decisions. Older save revisions no longer block new proposals involving the same player.

## Updating and save safety

Use Settings > Check for updates with a GitHub account that has repository access, or run the attached unsigned Windows x64 installer. Close Faceoff before overwriting a save. Back up your franchise before editing.

Line drafts, mock drafts and commissioner decisions are local plans. Play and simulate in NHL 27. Stored overall can remain unchanged after attribute edits. Some compressed saves cannot accept larger edits. The new contract batches passed export checks. In-game reload and upgrade testing on a second PC remain pending.

# 1.1.4

- Detect the latest franchise, show team artwork and separate preseason results from regular standings. Added player sections, scoring leaders and a local watchlist.
- Index local artwork on franchise open. Preview, crop, save and reset custom portraits in Blue Line only.
- Stream installer checks and reset invalid or stale download state. Added an offline release verification script.
- Recorded the [Windows verification matrix and open gates](docs/FRANCHISE_VERIFICATION.md). Six edits survived an isolated in-game advance, save and restart.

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

