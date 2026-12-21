# Blue Line development checklist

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
