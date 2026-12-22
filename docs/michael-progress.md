# Michael handoff | Native roster validation

## v1.3 development checkpoint

Branch `michael/roster-eligibility` from b93feaa, including v1.2.0 (2b6e4e1). Changes in 1c7f296 and 90b7817. No game reload was observed during this checkpoint.

### Lineup check and integration

Export a schema 1 board from Roster → Line boards → Named drafts and JSON. Open Roster studio → Lineup check and choose the file. The desktop smoke test used a real disposable BeAGM0 export and rejected a stale revision. Exact-position autofill left NHL F4 RW and AHL F3 LW, F4 LW, F4 RW, D2 RD and D3 RD open.

For jsim19, `window.ice.lineupReview(d.version, raw)` accepts UTF-8 JSON text up to 64 KiB and returns a read-only snapshot. Example response shape with illustrative labels only

```json
{"name":"Draft","career":"Example","issues":{"NHL":[],"AHL":[]}}
```

Show issue strings for each club. Empty arrays mean no detected issues. Discard previous results on error or save change. Invalid files, duplicate keys, mismatched revisions or changed source data require correction or reimport. No deployment is authorized by this check.

### Replay evidence

Run `python compare_rosters.py BEFORE AFTER 825` on disposable November 2, 2026 manual BeAGM0 copies. Use DATA hash prefix b0bf3e3c as BEFORE and 1b62067b as AFTER. Repeat with 822 and 1423faa6. Starting NHL count was 23 with Matinpalo injured for 32 days.

- All 47 club and jersey assignments matched in both directions. Reverse replay is diagnostic only.
- Halliday (#34) differed in 92 YQgr values including 44 toWX ordering values. Reverse differed in 101 including 45 ordering values. The planner would clear eight unverified fields on his row and exceed 23 registrations. Both reasons now appear in review.
- Halttunen (#41) differed in 45 ordering values in each direction. Check rowFieldsMatch separately from matched. Preserve review gates until ordering, the 48 other Halliday differences, waiver flags and seasonal allowances are understood.

### Automated results

- Project checks from release/Michael-Blue-Line.md passed with 182 Python tests, two opt-in skips, 50 Node tests, production build and diff check. Staged Windows viewer smoke passed on BeAGM8 before the last Python guard.
- With BLUE_CONTRACT_SLOT set to disposable manual BeAGM0, test_contract_exports.py passed separately. Salary, remaining term, type and a two-player batch each passed 33 checksum checks, reparsing of all players’ contract fields, club and jersey comparisons, backup and source hashes and stale replay refusal.
- BeAGM11 with BLUE_TEST_SLOT and BLUE_EXPECT_SIZE_REFUSAL=1 passed the size refusal case without changing hashes.
- v1.1.4 updater detected and downloaded v1.2.0 from private GitHub and verified the installer. The confirmation dialog simulated cancellation. Installation and restart remain untested.

### Resume here

Two Faceoff processes were running. After normal exit, set BLUE_TEST_SLOT to an isolated disposable manual slot, unset BLUE_MOCK_IDLE and BLUE_EXPECT_SIZE_REFUSAL and run `.venv/Scripts/python.exe -m pytest -q test_ratings_roundtrip.py` with PYTHONPATH set as in the roadmap. Verify overwrite and restore hashes. Reload each contract variant in game, then advance the batch one day in game and reload again.

Collect controlled healthy, scratched, injured and IR pairs. Check both clubs after eligible moves including payroll, protected positions, goalies and special units. Continue derived overall testing and the isolated Windows install, restart and recovery matrix. Keep uncertain writes disabled.

## Historical handoff after v1.2.0

PRs #6 through #9 shipped in 2b6e4e1. Use michael/roster-eligibility from updated master. Follow the latest release/Michael-Blue-Line.md and ROADMAP.md. Earlier branch instructions below are historical.

## Archived development notes

Resume michael/native-roster-validation from origin. Base e341c9a includes both prior editor branches. The checkout beside Companion keeps research/simlab untouched. Read release/Michael-Blue-Line.md. No version bump, merge or release. PR #7 is open. PR #6 at b33d70d was tested together with this branch in an isolated archive. Neither PR was merged.

## Current checkpoint after PR #8

Michael and jsim19 prompts are on canonical master 10077d3. Read the current Michael prompt from origin/master while PR #7 is open. Commit 490fa7b adds Roster studio → Change log. This is a comparison between the last two eligible imports, including edits. It cannot identify a trade cause or confirm career continuity. No live saves were written.

Optional integration for jsim19 after PR #7 merges: League.observedChanges is missing or null when there is no comparison, empty when there were no supported changes, or a list like this.

~~~json
[{"playerId":473,"name":"Claude Giroux","oldTeam":20,"newTeam":20,"field":"Salary","before":"$2,000,000","after":"$2,005,000"}]
~~~

Use baseline and overview.simulationDate as the observed interval. Field labels are Club, Signed status, Salary, Years left, Contract type, Injury recorded, Injury cleared and Injury updated. Values are display strings. Use the player ID within the current snapshot only. Never assume two observations are separate transactions or automatically attach personal notes to a different career.

An isolated combined tree of 490fa7b and 10077d3 passed 178 Python tests with one opt-in skip, 42 Node tests and the production build. Electron on PR #7 reloaded a disposable BeAGM0 and showed exactly the two expected salary differences for Giroux and Cousins. Run scripts/development-smoke.cjs --contracts BEFORE AFTER with both folders named BeAGM0 from the two-salary smoke. No NHL reload was tested. Next verify term and type persistence, rollback and active roster rules on disposable game checkpoints. Keep the process guard intact.

## Prior checkpoint

- a21fc39 adds Roster studio → Development. The service compares adjacent imports in the same folder with matching slot and controlled team and nondecreasing dates. A repeated import preserves the last report. It skips duplicate IDs, missing birth dates, changed identities and switches between goalie and skater. The report includes manual edits. Same-team career reuse remains ambiguous. The desktop Python launcher now uses the development virtual environment for media. No Pillow import error recurred in the combined runs.
- 95913a7 adds Roster studio → Contracts. Batch edits cover salary, remaining term and type on one signed NHL roster. Flat three-year estimates cover the selected roster. The service checks verified team payroll, field bounds and cap limits. An uncertain batch cannot get a write ticket. Direct service exports of two +$5,000 edits passed 33 checksum checks on each of BeAGM0 and BeAGM8. The combined desktop test exported the Giroux and Cousins salary changes from a disposable BeAGM0. Term and type still need game verification. No extension negotiations or annual clauses.
- 99c4797 shows both registration totals and injury context. Of 48 unique DATA samples from the trial manual slots, Ottawa had 23 players in 39 and 24 in nine. No sample permitted a single recall under the conservative limit. Run compare_rosters.py BEFORE AFTER 825 on the November 2 trial pair with DATA SHA-256 prefixes b0bf3e3c and 0969b463. Stephen Halliday moved from Belleville to Ottawa wearing 34. All 47 registrations and jersey numbers matched the predicted result. Matinpalo had an injury record. These are existing captures. No new native write or injury exemption was proven.

### Integration results

The combined test used git merge-tree --write-tree HEAD origin/pr6 and git archive in a disposable directory, with project dependencies linked. No branch merge. Earlier combined development smoke confirmed Speed 84 to 85 and 83 to 84 after Reload results. At 99c4797 plus b33d70d, python -m pytest -q passed 171 with one optional skip, node --test *.test.cjs passed 35 and npm.cmd run build passed. The combined contract smoke also passed. Run scripts/ratings-smoke.cjs with the trial argument below and --contracts for that workflow. Run scripts/development-smoke.cjs ORIGINAL_BEAGM0 EXPORTED_BEAGM0 using two folders named BeAGM0 and the prior ratings export. All scripts use local test data. Never commit fixtures.

### Resume in this order

1. On an idle game machine run the unmocked BeAGM0 temporary restore check below. Verify the two contract edits in game, advance and reload. Test term and type separately. Repeat the real upgrade on a disposable Windows profile.
2. Compare healthy and injured saves including IR assignments, scratch status and waiver prompts. Identify active counts separately from registrations before changing the 23-player gate. Find or create a 22-player disposable roster for a verified recall.
3. Test saved lineup draft validation against an actual PR #6 JSON export. Then address verified pick ownership, annual contract schedules and multi-asset trade validation. Keep transactions advisory until the corresponding native records are proven.

## Earlier evidence



- c9b36aa adds an Electron smoke test. Use node_modules/.bin/electron.cmd scripts/ratings-smoke.cjs --trial-slot=blueline-<32 lowercase hex digits>/BeAGM0 after building, with a disposable trial copy. A fresh temporary profile rejected duplicate rows, accepted reordered Speed changes, cancelled, reviewed again and exported. Artwork unavailable during testing because the system Python 3.13 media helper inherited Python 3.12 Pillow. The app service and ratings export succeeded. Use matching Python environments for media verification.
- 6dfdb26 adds read-only compression and progression tools. In the project PowerShell environment set PYTHONPATH to the absolute release/extra folder and use .venv/Scripts/python.exe to run save_diagnostics.py with one or more manual slot directories. It attempts Speed +1 on one and two skaters. Outer frame at byte 17 contains changed inner frames 1 and 3 on successful probes. These are compressed frame sizes in bytes. Growth within free space can pass without DATA expansion.

| Slot | Original | Single delta | Pair delta | Outcome |
| --- | ---: | ---: | ---: | --- |
| BeAGM0 | 2079209 | +260 | +261 | Both verified in memory |
| BeAGM11 | 2242940 | +347 | +392 | Both refused expansion |
| BeAGM8 | 2083011 | 0 | -4 | Both verified in memory |

- Run compare_players.py BEFORE AFTER 473 474 475 on the same career. Giroux Speed 84 to 85 and Cousins 83 to 84 changed active, base and growth, with stored overalls still 85 and 79. Player 475 remained unchanged. No post-game simulation evidence. Match requires unique ID and matching name and DOB. An identity edit requires manual comparison. Growth interpretation remains provisional.
- Equipment inventory matched across the two copies. 3,769 skater layouts qualified and 865 records were excluded. Only one matched the existing Elite Edges arrangement at tier 2. Supported optional fields are helmet (23 or 32), jersey_tuck (0–2), shoulder_pads (0–1) and experimental elite_edges_tier (1–3 on the known layout only). Numeric options are omitted for unsupported records. No new ability writes. Unknown codes are tallied in local diagnostic JSON only.
- ad2cec2 and 52f16d8 check both teams, registration, injuries, club ownership, contract, duplicate numbers, seasonal limits and projected annual salary. Raw payroll can be prorated. Only use the annual contribution estimate when the original payroll matches its formula. Retention, buyouts and daily accrual remain unverified. On 0, 8 and 11 a Blais recall exceeded 23 registrations and a Blais/Giroux swap required waiver confirmation. Both cases returned reviewOnly messages without an export ticket. This also hides game automation for those ambiguous reviews. The 23-player warning is conservative during preseason. No live roster move was exported. Both-club reparse checks passed synthetic tests only.
- Contracts currently expose salary in dollars per year (5,000 increments), term in remaining years and type 0 one-way or 1 two-way. Player draft_year, draft_round, draft_pick and draft_team describe selection history. Future pick ownership, annual clauses, retention, NTC and NMC are unverified. Leave them unavailable.

## Optional proposal contract for jsim19

Run lineup_validation.py SLOT DRAFT.json to check a local draft against the imported snapshot. No save writes or deployment. Matches PR #6 schema 1. Each board maps a slot to the compact JSON string of [playerId, birth ISO date or null, null for positive IDs or name otherwise]. Supply both boards, same snapshot revision and controlled team. Example fragment intentionally has missing slots to demonstrate the error report.

~~~json
{"schema":1,"career":"Ottawa","name":"Opening","revision":"<league.version>","team":20,"boards":{"NHL":{"F1 C":"[123,null,null]"},"AHL":{}}}
~~~

Returns NHL and AHL arrays of issues, exit 1 for lineup problems. Requires full even-strength units and two goalies per board. Scratches and special units are optional. Started special units require all positions. Reuse across units is allowed. Does not prove game acceptance.

## Checks and next steps

1. Standard python -m pytest -q passed 145 with one opt-in skip and a FastAPI warning. Node 24 node --test *.test.cjs passed 27. npm.cmd run build and git diff --check passed. Local installer metadata checks passed v1.1.3 and v1.1.4 against matching package and lock files using the newer offline checker. No isolated Windows account or VM was used. Actual install, settings migration and restart still need testing.
2. The opt-in BeAGM11 refusal test passed and preserved hashes. The BeAGM0 real-process test exported, then failed safely with Faceoff running. Close Faceoff and all trial games before repeating with BLUE_TEST_SLOT set to a full disposable slot and both BLUE_MOCK_IDLE and BLUE_EXPECT_SIZE_REFUSAL unset. Run python -m pytest test_ratings_roundtrip.py -q. Then test UI overwrite, profile refresh, restore and a separate in-game day and reload. Do not confuse the historical mocked test with this run.
3. Test a healthy eligible recall on a checkpoint with room and verified payroll. Confirm both registrations, lineup changes and salaries after game reload. Verify seasonal roster rules, waiver exemptions and active counts before relaxing review gates. Compare gear and development against one-field game saves. Run the validator on an exported PR #6 draft after integration.
