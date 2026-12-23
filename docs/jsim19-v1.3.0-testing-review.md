# Blue Line v1.3.0 testing review for Michael

**Tester** jsim19 · [Windows release](https://github.com/MichaelMTT/blue-line/releases/tag/v1.3.0) · **Source** tester-completed checklist

**174 of 390 checks were marked.** The tester recorded 160 passes, 10 partial results and 4 failed checks across two features. The remaining 216 checks were untested. This report summarizes the submitted marks. No independent retest was performed for this report. The tester left the distribution decision and numerical ratings blank.

## What needs attention first

| Area | Evidence from the tester | Suggested follow-up |
| --- | --- | --- |
| Supported abilities (§6) | Failed in the editor and in-game persistence columns. Supported equipment passed both. | Identify the player, ability and tier, then compare the available control, saved value and in-game display. Determine whether the editor failure prevented a valid persistence test. |
| Prospect watchlists (§12) | Adding and removing both failed. Prospect browsing and filtering passed. | Reproduce from a prospect profile with a new list, then with an explicitly selected existing list. Check whether the control is available and whether membership agrees with the dashboard after reopening. |
| Save protection (§9) | 28 passes, including overwrite, automatic backup, persistence after advancing a day, in-game restore, open-game refusal and failed-export playability. | Still untested are draft usability after cancellation, completeness after restore, stale-edit refusal after an in-game save and protection against restoring a different franchise’s backup. Prioritize the last two on isolated copies. |

The checklist does not identify the affected players, team, slot, dates or reproduction frequency. The failure marks alone do not establish a root cause. No corruption was reported. The unchecked safety cases remain open.

## All ten partial checks

| Section | Marked partial | Context for review |
| --- | --- | --- |
| 3 | Dashboard injuries | Some diagnosed injuries appeared unconfirmed. The source and timing of estimated returns were unclear. The roster injury check passed separately. |
| 4 | Goalie statistics | Compare team and season scope against the game. |
| 4 | Goalie wins, save percentage and GAA | Wins and OTL were specifically reported inconsistent. Losses were uncertain. The combined mark does not isolate a save percentage or GAA defect. |
| 4 | Standings order | Some ordering differed. Tiebreakers are a hypothesis to verify. |
| 5 | Potential and accuracy comparison | Separate displayed labels from stored values. |
| 6 | Potential persistence | The editor passed, but persistence was inconsistent. Potential accuracy passed in both columns. Fighting frequency persistence was untested. |
| 6 | Overall immediately after an attribute edit | The day-later recording step passed. Recalculation remains unverified. The tester reported no recalculation in either view. |
| 8 | Available cap space | Reported as imprecise and unclearly labeled. Payroll and the cap limit passed. |
| 8 | Contract type change | The tester observed that switching to two-way did not change waiver eligibility. Verify contract type and waiver status independently. |
| 11 | Transaction reporting | Team, assignment, roster count, number, profile and contract checks passed. The reporting check was partial. |

## Remaining coverage

Entirely untested sections include installation and updating, mass editing, line combinations, career history, commissioner tools, online GM, planning backups, usability and long-term progression. For the next pass, prioritize §9 safeguards, §16 backup recovery, §10 invalid and stale lineups, then §7 batch changes. Coordinate §15 with a second tester. Earlier development tests were not counted as v1.3.0 release checks.

| Section | Passed | Partial | Failed | Untested |
| --- | ---: | ---: | ---: | ---: |
| 1. Installation and auto-updater | 0 | 0 | 0 | 13 |
| 2. Game detection and settings | 6 | 0 | 0 | 4 |
| 3. Franchise dashboard | 13 | 1 | 0 | 2 |
| 4. League and statistics | 12 | 3 | 0 | 2 |
| 5. Roster management | 11 | 1 | 0 | 4 |
| 6. Player profiles and editing | 42 | 2 | 2 | 1 |
| 7. Mass roster editor | 0 | 0 | 0 | 14 |
| 8. Contracts and salary cap | 22 | 2 | 0 | 1 |
| 9. Save, export, overwrite and restore | 28 | 0 | 0 | 4 |
| 10. NHL and AHL line combinations | 0 | 0 | 0 | 29 |
| 11. Transactions and roster movements | 14 | 1 | 0 | 9 |
| 12. Scouting, prospects and draft management | 2 | 0 | 2 | 11 |
| 13. Career history, development and GM journal | 0 | 0 | 0 | 18 |
| 14. Trade centre and commissioner tools | 0 | 0 | 0 | 16 |
| 15. Online GM functionality | 0 | 0 | 0 | 16 |
| 16. Local planning backups | 0 | 0 | 0 | 13 |
| 17. Player pictures and team assets | 10 | 0 | 0 | 2 |
| 18. UI, usability and performance | 0 | 0 | 0 | 21 |
| 19. Long-term franchise testing | 0 | 0 | 0 | 36 |
| **Total** | **160** | **10** | **4** | **216** |

Each checkbox counts once. In §6, editor behavior and persistence count separately for each field. In §19, each milestone has three separate checks. Section 20 is a collection inventory, excluded from the totals. All 19 before/after pairs were unmarked, so availability of all 38 snapshots is unknown. No saves are included.

## Additional tester observations

- Custom portraits appeared universal. Clarify the intended scope across careers. The persistence and player-matching checks were marked passed.
- The Results screen showed green for every game. The tester requested red for losses and green for wins.
- Some AHL players appeared on the in-game team without contracts. The Contracts view omitted unsigned players.
- Mass editing seemed limited, although the mass editor test section was blank.
- Draft class browsing appeared to reveal overall ratings and development information.

## Requested improvements in the tester’s order

1. In the Statistics tab, when you switch to view Teams statistics, the filters disappear that are available in the other dropdown options
2. Expand Standings into more traditional view (League, Division, Wildcard/Playoff)
3. In League Database, be able to filter by league before filtering team, and be able to search in team filter
4. In Results, would be nice to click game and see box score style summary
5. Potential accuracy, need an "Exact" option / more clear labels
6. Need visibility and edit controls for contract clauses
7. Projected NHL ETA for prospects
8. Need visibility and edit controls for x-factors
9. Need cleaner transaction screen
10. Need visibility to draft picks

## Item-level checklist

The original marks below preserve the distinction between pass, partial, failure and untested. Blank boxes mean untested. Directions in the source checklist describe test procedures and do not establish that a step was performed.

### 1. Installation and auto-updater · Critical

Skip the upgrade steps if already on v1.3.0.

- [ ] Launch the previous installed build
- [ ] Confirm automatic detection of v1.3.0
- [ ] Manually check for updates
- [ ] Read the release notes and confirm the version
- [ ] Download the update
- [ ] Cancel setup and confirm the old build still works
- [ ] Install without uninstalling the previous version
- [ ] Restart and confirm v1.3.0
- [ ] Check that the update prompt stays dismissed
- [ ] Verify previous settings
- [ ] Verify local plans, backups and custom portraits
- [ ] Launch offline
- [ ] Close and reopen normally

### 2. Game detection and settings

- [ ] Automatically detect NHL 27
- [ ] Automatically detect the save directory
- [x] Select the game folder manually
- [x] Select the save folder manually
- [x] Try an invalid folder and check the error
- [x] Restart and verify saved paths
- [x] Verify all expected franchises appear
- [x] Switch between franchises
- [ ] Check for data leaking between franchises
- [ ] Load a franchise with missing game assets

### 3. Franchise dashboard

Compare each item directly with NHL 27. Flag unavailable or inferred information that looks confirmed.

- [x] Controlled team
- [x] Logo and colours
- [x] Franchise date
- [x] Season and stage
- [x] Wins, losses and overtime losses
- [x] Points
- [x] Goals for and against
- [x] Previous game and score
- [x] Upcoming opponent
- [x] Schedule
- [x] Standings
- [⚠️] Injuries
- [x] Recent transactions
- [x] AHL affiliate
- [ ] Charts and reports
- [ ] Shortcuts and navigation

### 4. League and statistics

- [x] Browse every available NHL team
- [x] Browse AHL teams
- [x] Search by full player name
- [x] Search partial names
- [x] Search accented names
- [x] Sort statistics
- [x] Apply filters
- [x] Compare league scoring leaders
- [x] Compare team scoring leaders
- [⚠️] Check goalie statistics
- [x] Compare games played, goals, assists and points
- [x] Compare plus/minus and penalty minutes
- [⚠️] Compare goalie wins, save percentage and GAA
- [⚠️] Check standings order
- [x] Check completed game results
- [ ] Check opponent reports
- [ ] Verify zero-game players display correctly

### 5. Roster management

- [x] Compare the full NHL roster
- [x] Compare the full AHL roster
- [x] Verify player counts
- [x] Check forwards, defence and goalies
- [ ] Check scratches
- [x] Check injuries
- [x] Verify jersey numbers
- [x] Compare ages
- [x] Compare overall ratings
- [⚠️] Compare potential and accuracy
- [x] Compare player roles
- [x] Check signed and unsigned players where available
- [ ] Compare two players
- [ ] Compare NHL and AHL depth
- [ ] Look for duplicate or missing players
- [x] Open profiles and verify identities

### 6. Player profiles and editing · Critical

Change one supported field at a time. Verify it in the editor and again after loading the same slot in NHL 27. Mark read-only or unavailable fields separately.

| Field | Editor works | Persists in game |
| --- | --- | --- |
| First and last name | x | x |
| Jersey number | x | x |
| Position | x | x |
| Handedness | x | x |
| Height and weight | x | x |
| Birth date | x | x |
| Player type | x | x |
| Potential | x | ⚠️ |
| Potential accuracy | x | x |
| Fighting frequency | x | ☐ |
| Skating | x | x |
| Shooting | x | x |
| Passing | x | x |
| Defence | x | x |
| Physical attributes | x | x |
| Goalie attributes | x | x |
| Supported abilities | ❌ | ❌  |
| Supported equipment | x | x |

#### Additional checks

- [x] Try minimum allowed attributes
- [x] Try maximum allowed attributes
- [x] Try invalid numeric inputs
- [x] Try a duplicate jersey number
- [x] Change multiple fields on one player
- [x] Change multiple players
- [x] Cancel changes
- [x] Reopen an edited player
- [x] Check unrelated attributes remain unchanged
- [⚠️] Record overall immediately after an attribute edit
- [x] Record overall after advancing one day in game. Recalculation remains unverified

### 7. Mass roster editor

- [ ] Open the spreadsheet
- [ ] Edit multiple ratings for one player
- [ ] Edit five players together
- [ ] Edit ten or more players together
- [ ] Mix player positions
- [ ] Identify changed cells
- [ ] Check rejection of invalid values
- [ ] Review the complete change summary
- [ ] Cancel a batch
- [ ] Export a batch
- [ ] Overwrite a disposable slot with a batch
- [ ] Verify every edited player in NHL 27
- [ ] Check unedited players remain unchanged
- [ ] Record any compression or save-size refusal

### 8. Contracts and salary cap · Critical

Compare the figures with NHL 27. Use separate disposable checkpoints for each contract edit.

- [x] Team payroll
- [x] Cap limit
- [⚠️] Available cap space
- [x] Individual salaries
- [x] Remaining years
- [x] Contract types
- [x] Expiring contracts
- [x] Future commitments
- [x] NHL and AHL contract details
- [ ] Three-season projections

#### Contract editing

- [x] Increase one salary
- [x] Decrease one salary
- [x] Increase remaining term
- [x] Decrease remaining term
- [⚠️] Change a supported contract type
- [x] Change salary and term together
- [x] Edit multiple contracts
- [x] Check projected payroll updates
- [x] Load the edited slot in NHL 27
- [x] Check each edited contract
- [x] Advance one day in game
- [x] Save, fully close the game and reload
- [x] Confirm contract edits persist
- [x] Reload the updated franchise in Blue Line
- [x] Compare values and flag unintended changes to cap hit, status, clauses, free agency or other players

### 9. Save, export, overwrite and restore · Highest priority

Never interrupt a write, force-close during saving or replace a whole slot with a raw export.


#### Cancel

- [x] Make an edit and select Cancel
- [x] Verify original files remain unchanged
- [ ] Check whether the draft is preserved and editing remains usable

#### Export

- [x] Make an edit and select Export
- [x] Check that the export exists
- [x] Verify original files remain unchanged
- [x] Check the instructions are clear
- [x] Apply the export through the supported workflow on a disposable copy

#### Overwrite

- [x] Make an edit and select Overwrite with Faceoff closed
- [x] Confirm a dated backup appears
- [x] Confirm automatic refresh
- [x] Reopen the player and verify the edit
- [x] Launch NHL 27
- [x] Choose Load and select the exact edited slot
- [x] Confirm the franchise is recognized
- [x] Verify edited values
- [x] Advance one day in game
- [x] Save and reload
- [x] Check that changes persist

#### Restore

- [x] Close Faceoff completely
- [x] Open Results
- [x] Find the original automatic backup
- [x] Restore it
- [x] Verify original values in Blue Line
- [x] Load the restored slot in NHL 27
- [x] Confirm original values in game
- [ ] Check for missing franchise information

#### Safety checks

- [x] With Faceoff running, check that Overwrite is blocked on a disposable slot. Stop if it proceeds
- [ ] After an in-game save, close Faceoff and confirm an older edit is rejected
- [ ] Confirm backups for other franchises cannot be restored to this slot
- [x] Check repeated overwrites create separate backups
- [x] Confirm a failed export leaves the original save playable

### 10. NHL and AHL line combinations · New in v1.3.0

Planning and validation are local. Native in-game deployment remains under development.

- [ ] Build four NHL forward lines
- [ ] Build three defence pairs
- [ ] Assign starter and backup goalies
- [ ] Configure power play
- [ ] Configure penalty kill
- [ ] Configure scratches
- [ ] Repeat for the AHL affiliate
- [ ] Try automatic selection
- [ ] Change assignments manually
- [ ] Clear one position
- [ ] Clear the entire lineup
- [ ] Undo a change
- [ ] Save a named lineup
- [ ] Create several named lineups
- [ ] Reopen a saved lineup
- [ ] Export and import a lineup

#### Lineup validation

- [ ] Check both active boards against the current save
- [ ] Check an original named draft
- [ ] Check an exported board through Roster studio → Lineup check
- [ ] Try a prohibited duplicate assignment
- [ ] Leave positions empty
- [ ] Try a goalie in an invalid position
- [ ] Try an injured player
- [ ] Try a player from another organization
- [ ] Check a previously drafted lineup after a trade
- [ ] Assess warning accuracy and clarity
- [ ] Edit a validated lineup and verify results clear
- [ ] Undo and confirm stale results stay cleared
- [ ] Preview repairs and verify the original draft remains intact

### 11. Transactions and roster movements

Perform each action in NHL 27. Save and reload in Blue Line after each one. Keep paired copies for section 20.

- [x] Send down an NHL player
- [x] Recall an AHL player
- [ ] Scratch a player
- [ ] Return a scratch to the lineup
- [x] Change a jersey number
- [x] Trade one player for another
- [x] Complete a multi-player trade
- [ ] Trade a draft pick
- [x] Sign a free agent
- [ ] Release or buy out a player if available
- [x] Place a player on waivers if available
- [ ] Claim a player if available
- [x] Observe an injury
- [ ] Observe a recovery

#### After each transaction

- [x] Verify organization
- [x] Verify NHL or AHL assignment
- [x] Check roster count
- [x] Check jersey number
- [x] Check player profile
- [x] Check salary and contract
- [⚠️] Check transaction reporting where available
- [ ] Confirm lineup plans flag moved or missing players
- [ ] Check for duplicates
- [ ] Verify uncertain native moves are blocked or flagged for review

### 12. Scouting, prospects and draft management

Record missing features and which actions only affect local plans.

- [x] Browse prospects
- [x] Search and filter
- [❌] Add to watchlist
- [❌] Remove from watchlist
- [ ] Create scouting assignments
- [ ] Edit assignments
- [ ] Create a local draft board
- [ ] Reorder rankings
- [ ] Create or edit local prospects where supported
- [ ] Run a mock draft
- [ ] Review results
- [ ] Link a prospect
- [ ] Undo the link
- [ ] Restart and check saved plans
- [ ] Check separate franchises retain separate plans

### 13. Career history, development and GM journal · Expanded in v1.3.0

- [ ] Create an initial checkpoint
- [ ] Advance several days in NHL 27
- [ ] Reload the franchise
- [ ] Compare checkpoints
- [ ] Verify rating changes
- [ ] Verify contract changes
- [ ] Verify team changes
- [ ] Verify injury changes
- [ ] Review career reports
- [ ] Record an observed interval
- [ ] Record it again and check for duplicates
- [ ] Try multiple same-day checkpoints
- [ ] Check history after a trade
- [ ] Check how missing periods are identified
- [ ] Create journal entries
- [ ] Edit and remove entries where supported
- [ ] Review the GM inbox
- [ ] Restart and check history persists

### 14. Trade centre and commissioner tools

- [ ] Create a trade proposal
- [ ] Add multiple players
- [ ] Add draft picks where supported
- [ ] Review salary implications
- [ ] Review depth implications
- [ ] Create a counteroffer
- [ ] Accept a proposal
- [ ] Reject another proposal
- [ ] Archive a proposal
- [ ] Reopen archived decisions
- [ ] Export a proposal
- [ ] Import a proposal
- [ ] Test a player who has since moved
- [ ] Check stale proposal handling
- [ ] Use a previously proposed player in a new proposal
- [ ] Verify local approvals never imply a completed in-game trade

### 15. Online GM functionality · Michael and jsim19

Test supported management workflows together. Shared gameplay and GM Connected simulation are outside this release.

- [ ] Host a test session
- [ ] Join from a second computer
- [ ] Connect a GM
- [ ] Verify assigned team
- [ ] Compare franchise information on both computers
- [ ] Submit a guest proposal
- [ ] Review on the host
- [ ] Test acceptance and rejection
- [ ] Try supported counteroffers
- [ ] Submit a lineup plan
- [ ] Verify guests cannot overwrite the host save
- [ ] Disconnect and reconnect
- [ ] Try an invalid connection code
- [ ] Test connection loss while idle
- [ ] Check proposal history
- [ ] Check each team can only modify its own plans

### 16. Local planning backups · New in v1.3.0

- [ ] Create a planning backup
- [ ] Include lineups, scouting, watchlists and other supported plans
- [ ] Preview contents
- [ ] Import into a clean test workspace
- [ ] Verify all supported data returns
- [ ] Import twice
- [ ] Create conflicting local edits before import
- [ ] Check conflict detection
- [ ] Preserve existing plans when requested
- [ ] Cancel import
- [ ] Try an invalid backup
- [ ] Try a different franchise’s backup
- [ ] Verify importing plans leaves NHL save files unchanged

### 17. Player pictures and team assets

- [x] Check NHL logos
- [x] Check AHL logos
- [x] Check player portraits
- [ ] Check missing portrait placeholders
- [x] Assign a custom portrait
- [x] Restart and verify it persists
- [x] Reload the franchise and verify it persists
- [x] Test identical or similar names
- [x] Test accented names
- [x] Check traded players retain correct portraits
- [x] Look for mismatched photos
- [ ] Verify missing media causes no crash

### 18. UI, usability and performance

Record slow, cluttered, confusing or inconsistent interactions.

- [ ] Test 1920×1080
- [ ] Try a smaller window
- [ ] Maximize the window
- [ ] Try 125% or 150% Windows scaling if available
- [ ] Check overlapping elements
- [ ] Check clipped text
- [ ] Check inaccessible buttons
- [ ] Test horizontal and vertical scrolling
- [ ] Check table headers and sorting
- [ ] Test dropdowns
- [ ] Test modal windows
- [ ] Test keyboard navigation
- [ ] Check contrast and readability
- [ ] Observe loading indicators
- [ ] Review error messages
- [ ] Switch sections rapidly
- [ ] Open several profiles consecutively
- [ ] Reload a franchise repeatedly
- [ ] Leave Blue Line open for an extended period
- [ ] Monitor memory and responsiveness
- [ ] Close the app and verify its background processes exit

### 19. Long-term franchise testing

Advance in NHL 27. Save at each available milestone and test edits on a separate copy. Watch for season rollover issues, expired contracts, drafted players, progression, retirements and historical statistics.

| Milestone | Loads correctly | Data accurate | Editing works |
| --- | --- | --- | --- |
| Preseason | ☐ | ☐ | ☐ |
| Opening night | ☐ | ☐ | ☐ |
| After one game | ☐ | ☐ | ☐ |
| After seven days | ☐ | ☐ | ☐ |
| After one month | ☐ | ☐ | ☐ |
| Trade deadline | ☐ | ☐ | ☐ |
| End of regular season | ☐ | ☐ | ☐ |
| Playoffs | ☐ | ☐ | ☐ |
| Offseason | ☐ | ☐ | ☐ |
| NHL Draft | ☐ | ☐ | ☐ |
| Free agency | ☐ | ☐ | ☐ |
| Beginning of season two | ☐ | ☐ | ☐ |

### 20. Saves needed for development

Preserve paired snapshots for Michael where possible. Change one thing between saves. Label the parent folders with the event, date and before or after. Keep the original BeAGM folder name and all contents, including DATA, INDEX, NAME and sce_sys. Keep these files private and outside GitHub.

| Scenario | Before | After |
| --- | --- | --- |
| Healthy player send-down | ☐ | ☐ |
| AHL player recall | ☐ | ☐ |
| Player requiring waivers | ☐ | ☐ |
| Waiver-exempt player | ☐ | ☐ |
| Player scratched | ☐ | ☐ |
| Player injured | ☐ | ☐ |
| Player recovered | ☐ | ☐ |
| Player traded | ☐ | ☐ |
| Free agent signed | ☐ | ☐ |
| Contract extension | ☐ | ☐ |
| Contract type changed | ☐ | ☐ |
| NHL lines changed | ☐ | ☐ |
| AHL lines changed | ☐ | ☐ |
| Starting goalie changed | ☐ | ☐ |
| Power-play lines changed | ☐ | ☐ |
| Penalty-kill lines changed | ☐ | ☐ |
| Draft pick traded | ☐ | ☐ |
| Prospect drafted | ☐ | ☐ |
| Season rollover | ☐ | ☐ |
