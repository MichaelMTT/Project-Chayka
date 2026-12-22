# Michael handoff | Native roster validation

Resume michael/native-roster-validation from origin. Base e341c9a includes both prior editor branches. The checkout beside Companion keeps research/simlab untouched. Read release/Michael-Blue-Line.md. No version bump, merge or release. jsim19 PR #6 at b33d70d merged cleanly in a git merge-tree check only. No combined runtime test yet.

## Evidence from this push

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
