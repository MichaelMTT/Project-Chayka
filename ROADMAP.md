# Blue Line roadmap after v1.2.0

[Windows release and notes](https://github.com/MichaelMTT/blue-line/releases/tag/v1.2.0) · [Michael's prompt](release/Michael-Blue-Line.md) · [jsim19's prompt](release/jsim19-Blue-Line.md)

## Shipped in v1.2.0

PRs #6 through #9 are merged. The Windows installer includes organization depth, local NHL/AHL line drafts, spreadsheet ratings, signed contract batches, observed development and change reports, scouting and mock drafts, league analytics, GM journal and inbox, and local commissioner proposals. A recorded decision does not execute a trade. A later save revision releases old proposal reservations.

## Next milestone · v1.3 roster management

| Priority | Michael | jsim19 | Evidence needed |
|---|---|---|---|
| 1 | Verify overwrite, rollback, upgrade and contract edits | Test migration of existing local plans, portraits and boards | Disposable full-slot restore matches all original hashes. Restart preserves settings and local data. |
| 2 | Separate registrations from active players, IR, waivers and seasonal limits | Reconcile saved line drafts against new rosters and explain gaps | Compare before and after game saves. Unknown eligibility stays review-only. |
| 3 | Validate deployment and signed payroll after reloading both clubs | Provide preflight views for scratches, goalies, special teams and depth | Verify positions, numbers, salary and unaffected records in NHL and AHL after advancing one day. |
| 4 | Investigate refused compression, derived ratings and equipment codes | Integrate observed events into alerts, reports and timeline | No speculative writes. Test same-day edits, missing IDs and a replaced career. |

### Release checks

- [ ] Finish a real 1.1.4 to 1.2.0 upgrade, restart, rollback and second-PC folder check.
- [ ] Verify new contract fields in game and repeat restore with Faceoff closed. Record blocked and passed cases separately.
- [ ] Test a legal recall, send-down and injury replacement through a game reload. Retain waiver prompts when exemptions are unknown.
- [ ] Exercise both contributors' work together on the installed build. Include keyboard access and 1024/1344 layouts.

## Later targets

| Target | Remaining work |
|---|---|
| 1.4 | Validate native trades, draft pick ownership, retention, negotiations, waivers, buyouts and annual clauses. |
| 1.5 | Prove unique player creation, draft generation and post-draft reconciliation. Preserve existing prospect records. |
| 1.6 | Extend observed reports to multi-season history, awards and career records with explicit coverage. |
| 1.7 | Separate editable franchise rules from settings that can only be read or changed in game. |
| 1.8 | Add authenticated team control, conflict handling, host review, audit and distribution of a verified master save. |
| 1.9 | Test clean installs, upgrades and recovery, long careers, keyboard navigation and large leagues. |
| 2.0 | Complete a full season, playoffs, offseason and draft, then repeat across seasons with verified save and restore. |

Play and simulation remain in NHL 27. Use Results → Reload results after saving. Hosted head-to-head and launch-driven advancement remain out of scope.

## Earlier verification checklist

The table below is historical. See [release verification](FRANCHISE_VERIFICATION.md) for current evidence.

See [testing](TESTING.md) for evidence, [issues](KNOWN_ISSUES.md) for release gates and [format](SAVE_FORMAT.md) for field scope.

|Priority|Work|Status|Evidence and next gate|
|---|---|---|---|
|P0|Remove game-driven advancement|PASS — Verified programmatically only|Removed controls and rejected old IPC requests. Preserve manual reload and roster copies.|
|P0|Apply, back up and recover|PARTIAL|Disposable API rollback tests and Electron Overwrite with automatic profile refresh. Test other installations.|
|P0|Discover game, RC15 and saves|PARTIAL|Local and fixture paths. Test second PC.|
|P0|Franchise authority|PASS — Verified programmatically only|Slot-backed edits and roster reads. Repeat traded player check after game reload.|
|P1|Assigned number|PARTIAL|NHL card and re-save verified. Test affiliate, trade and retired numbers.|
|P1|Role and tendency|PARTIAL|Real combined save and separate encoding checks. Verify isolated changes individually in game.|
|P1|Derived ratings|FAIL|24 overall mismatches in sample. Do not deploy fitted equations.|
|P1|Existing editor fields|PARTIAL|Re-run full skater and goalie matrix in game.|
|P2|Private source and draft workflow|PARTIAL|Local package tests. Hosted workflow pending.|
|P2|Private stable updates|PARTIAL|Live release check and verified download passed. Full install and restart test pending.|
|P3|Media discovery|PARTIAL|Local portrait and crest scan. Check alternate installations and missing IDs.|
|P3|Yearly clauses|BLOCKED|No verified per-year record.|
|P3|X-Factors|PARTIAL|Elite Edges Specialist to Elite verified after reload. Other arrangements remain blocked.|
|P4|Slot picker|PARTIAL|12 slots discovered. Inspect populates metadata. Verify more seasons.|
|P4|Connection and editor|PARTIAL|Probe, role warnings and number validation. Results, save picker and update navigation revised. Validate on a second PC.|
