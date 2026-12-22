# jsim19 progress

## Scouting, draft planning and GM reports

Branch `jsim19/scouting-draft-inbox` from canonical master `d3d8ab230450438751f1b47b1c7801d8be07d286` including PR #6 integration 7a63622. Fork master matched after a nine-commit fast-forward. No PR #7 dependency. All changes are local planning and reporting. No native transaction, save writer, Studio report or version changes.

### Review path

1. Roster → Scouting centre. Select an imported draft year. Search with or without accents, filter by position, country, potential, hand and age at the simulation date. Missing overall sorts last. Open a profile and return to the filtered class.
2. Under Personal assignments select a career explicitly. Create a named list for the class. Use a fresh career name for a replacement save. The board never opens from slot or team alone. Assignment edits save locally. Due dates are compared with the simulation date. Ambiguous or missing identities retain their notes. Confirm a filtered replacement only when sure of identity.
3. Rank using Move up and Move down, pin favorites, compare up to four players of one group. Select a different group after deselecting the current group. Export JSON before replacing or resetting. Schema 1 files up to 1 MiB must match career and class. Review differences before replacing the active list. Undo history is local to the open list.
4. Supply a comma-separated practice order. Each selection advances the order. Best available uses stored overall. Reopen the career and list to resume. Undo pick works after reopening. No actual lottery, pick ownership, pick trades or scouting accuracy are inferred.
5. Overview → GM inbox. Enter the same career name. Inspect due reviews, injuries and recorded returns, expiring contracts, session lineup issues and observed moves. Expand for source details. Open profiles where unambiguous. Dismiss and restore alerts under the selected career. Imports with the same observation tuple collapse. A team change cannot prove a trade.
6. Roster → Trade comparison → Depth and salary review. Inspect both clubs before and after hypothetical outgoing and incoming players. Overview → Roster outlook shows a baseline. Primary-position targets assume four lines, three pairs and two goalies. Missing pay suppresses affected differences. The controlled club can also review vacancies on its local NHL board. Opponent deployment is unavailable.

### Tests and evidence

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- 42 Node tests passed, including all PR #6 and watchlist/portrait regressions. Fixtures cover unknown classes, reused and missing identifiers, same-slot career separation, corrupt boards, explicit reconciliation, resumed undo, deduplication, missing pay and inverse deltas. Python reported 119 passes, one optional ratings roundtrip skipped and one Starlette deprecation warning. TypeScript and Vite passed with bundler warnings. Diff checks passed.
- Isolated Windows Electron harness on disposable saves. Four imported classes from 2026 through 2029. Opened scouting by Space, created a list, added two prospects, changed rank, pinned a favorite, opened a profile and returned. Reopened a mock at 1 of 2 and undid to 0 of 2. Exercised inbox read, dismiss and restore. Dashboard, scouting, prospect profile, mock and trade report had no horizontal overflow at 1024 and 1344 CSS pixels. Exported a two-entry board and cancelled the reimport preview.
- Two disposable snapshots dated September 17 and 18, 2026 had 193 observed league changes. The controlled club retained its 23 eligible NHL and 24 eligible AHL identities. A separate in-memory fixture selected another club with a real changed roster from those same imports. PR #6 reconciliation detected the revision change, left the moved player's slot empty and preserved the original draft. No game transaction was established.
- Not verified in a packaged release, with a screen reader, or during live gameplay. No live saves touched. A controlled-club movement and an injury return still need a suitable pair of snapshots.

### Integration requests and rollback

Uses existing League, Player and open(player) props. Illustrative optional inputs for Michael if verified later follow.

~~~json
{"prospectUid":null,"pickOwnerTeamId":null,"pickNumber":12,"scoutingAccuracyPercent":null,"observedMovePlayerId":null}
~~~

UID would be a stable string across imports. Team and player IDs are integers, pick number is one-based, accuracy is 0–100 percent. Null or absent means unknown. Currently a prospect uses player ID, date of birth and name within an explicitly chosen class and career. Name changes can require manual reconciliation. Moves lack stable IDs. No retention, clauses, waivers or acceptance odds assumed.

Next check a packaged import of a changed class and confirm an unresolved assignment can be reattached only after explicit confirmation. Export boards before rollback. Previous versions ignore blue-scout-v1 and blue-inbox-v1 storage. No watchlist, line draft or save migration.

## Organization and planning batch

Branch `jsim19/organization-planning` from upstream master `e341c9a4a3ed55b8ce899370430f8ddd4993fe0f`, including integration 18206cb. PR #5 is merged. The fork's master was fast-forwarded 22 commits before branching. The GitHub connector supplied the canonical tree. The isolated Windows worktree matched its tree hash before edits.

### Delivered

1. Roster → Organization depth groups imported records once. Only a confirmed affiliate and matching owner with signed status and positive term qualify for boards. Unresolved includes conflicting owners, off-club loans and ambiguous identities. Filter by position, hand, health or contract and open a player to inspect.
2. Roster → Line boards supports independent NHL and AHL assignments. Use keyboard selects, Swap twice, Clear, Undo or confirmed reset. Best lines fills empty even-strength positions in depth order by stored overall, skipping injured and already assigned players. Check vacancies, mismatches, duplicate slots, stale identities and scratches. Special teams allow reuse between units.
3. Named drafts are immutable local snapshots under `blue-lines-v1/`. Type or select a career and draft. Save with a fresh name. Review a saved draft or import schema 1 JSON of at most 64 KiB. Compare current, requested and reconciled assignments. Enter the source career before applying an import. Missing or traded players leave holes. Exports include player identities and the snapshot revision. Share only intentionally.
4. Overview → Roster outlook checks session boards and links injured and expiring players. Estimates carry flat salaries through the stored term for three seasons with missing values counted separately. Includes affiliates. No native cap calculation.
5. Roster → Trade comparison uses confirmed signed NHL roster players from two clubs in the season. Estimated cap changes use full annual salary exchanged and assume NHL deployment. Unknown pay prevents a numeric delta. No acceptance odds or transaction submission.
6. Acceptance results below. The new panels do not invoke a native writer. Game deployment and save operations remain separate. Existing roster move plans do not automatically feed the new boards.

### Checks

~~~powershell
$env:PYTHONPATH = "$PWD/release/extra"
.venv/Scripts/python.exe -m pytest -q
node --test *.test.cjs
npm.cmd run build
git diff --check
git diff --cached --check
~~~

- 119 Python passes, one optional test skipped, one Starlette deprecation warning. 35 Node passes including PR #5 legacy watchlist and portrait fallback tests. Production build passed with bundler warnings. Diff and staged path checks passed.
- Fixture coverage includes empty affiliates, duplicate names and identities, trades, health and position conflicts, repeated special teams, stale revisions, malformed or oversized imports, missing salary and inverse trade deltas.
- Isolated Windows Electron harness using installed runtime and copied save. Observed 59 organization records, 47 owned contracts, 24 expiring, no recorded injuries. Dashboard, depth, profile, lines and trade screens had no horizontal overflow at 1024 and 1344 CSS pixels. Used Down and Enter on a player selector, filled both boards, saved a named draft, cleared an affiliate wing, reviewed the difference and applied it. Exported and reimported JSON. Apply was disabled until career confirmation. A one-for-one trade showed opposite estimated changes of USD 1,605,000.
- Optional ratings test with BLUE_TEST_SLOT pointing to a disposable copy reached the production idle guard and refused replacement with Faceoff running. Separate run with BLUE_MOCK_IDLE=1 and the same disposable source passed in 104.32 s. Only process-idle detection was mocked inside the temporary fixture. Verified two rating edits, reparse, backup and byte-identical restore.
- No live franchise change, game reload, installer test or full assistive technology pass. Watchlist and portrait checks this batch were automated regressions.

### Integration requests and limitations

Components use the existing League and player profile callback. Example fixture fragment for the current data contract follows.

~~~json
{"controlledTeam":0,"overview":{"affiliate":42},"players":[{"playerId":7,"owner":0,"team":42,"statusCode":0,"term":2,"salary":900000,"injury":null}]}
~~~

IDs are numeric, salary is annual USD, term is remaining seasons. A null affiliate disables affiliate eligibility. Missing salary is unknown. Missing or invalid drafts leave current boards untouched. Career selection remains manual because a stable career identifier is unavailable.

Michael should confirm optional saved deployment by club and slot, pick ownership, retention amounts in annual USD, waiver status, captain assignments and contract clauses before those indicators or assets are enabled. Unknown fields should be absent or null. Please distinguish unavailable readings from verified negative values. There is no native transaction or deployment request from these views.

### Next review and rollback

Reopen a saved draft after a real roster change on a disposable career. Confirm that a moved player leaves a vacancy and the previous draft stays available. Check packaged keyboard and screen-reader behavior and verify return dates on a save with injuries. Returning to the prior build ignores these drafts. Export before rollback for portability. No save migration is needed.

## Target 1.2

Branch `jsim19/watchlist-portraits` from MichaelMTT/blue-line master `1850ea0c9baa480762a4644dd16a785e12a82199`.

- `0135aa4` validates the active source in custom, linked, game and initials order. Rejects stale writes and late scan results.
- `1177951` adds explicit named watchlists and a read-only Abilities and gear section. No app version, save format or game automation changes.
- [Verification and migration](watchlist-portraits.md) records 115 Python and 24 Node passes, successful build and diff checks, Windows viewport and keyboard results and remaining limitations.

## Integration contract

No new shared API required. ProfileEquipment receives the current Player and version string. It calls the existing fields reader with a snapshot version, byte offset, numeric player ID and empty values. Example fixture request and response fragment follow.

~~~json
{"version":"fixture","offset":1234,"playerId":7,"values":{}}
~~~

~~~json
{"helmet":{"value":23,"choices":{"23":"CCM FitLite"}}}
~~~

Helmet, jersey tuck, shoulder pads and experimental Elite Edges use unitless numeric choice codes. Missing or unknown values are omitted. Failed reads prompt reopening. The portrait source action uses the existing photos bridge and returns a display label. A changed snapshot or installation invalidates outstanding operations.

## Next review

Use disposable same-slot, same-team franchises. Copy v1 into a named list in the first, reopen the second and confirm it starts unselected. Check a known eligible skater against the game for Elite Edges and gear. Repeat keyboard navigation and assistive technology checks in the packaged target build. Live NHL rendering, a full screen-reader pass and multi-season continuity are unverified.

After review and merge, branch from updated master for 1.3. Start with organization depth and NHL/AHL lineup fixtures. Keep special teams and lineup proposals local until deployment is verified. Include injury, captain and waiver indicators only where supported.
