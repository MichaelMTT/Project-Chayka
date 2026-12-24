# Blue Line roadmap

Current work is v2.0.0, a redesigned interface, box scores and reliable edits. The [changelog](../CHANGELOG.md) lists what shipped.

## Next · v1.6

| Order | Work | What is known |
|---|---|---|
| 1 | Coaches, scouts and team strategies | The bundled save library reads and writes them. Matched to in-game cards |
| 2 | Free agent signings, call-ups and captains | Unsigned players are readable. The changes the game makes for a signing are not mapped |
| 3 | League news and injuries | Not started |

Interface: move saved lines into Roster and extensions into Contracts, review and write several changes together, merge the Statistics filters into one row, fill out Team hub, and use tabs on player profiles.

## Later

- Draft order after the lottery. A pick swap showed in game, but the draft itself was not seen.
- League salary rules. Changing the cap before the season changeover crashed the game.
- Owner goals were not found in the save.
- Offseason work needs saves from that part of the year.

Play and simulation stay in NHL 27. A new kind of save write needs an in-game load, save and reload first.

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
