# jsim19 progress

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
