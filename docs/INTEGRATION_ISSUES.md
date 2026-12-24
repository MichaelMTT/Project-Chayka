# Integration issues

## Settled

- **Goals arrived twice.** Since 0.3.0 a goal is one event with its expected goals. `isShot` in `analytics/derive.mts` still counts one attempt for both the old and the new form.
- **Replays after an engine change.** Version 0.2.0 is frozen and registered, so its recordings still open. A recording from an engine this build lacks keeps its result and says why it cannot be watched. A recording that plays differently is refused, even when the score matches.
- **Intermissions.** The state sent at a period end is the finished period at 0:00.
- **Strength text.** The engine writes "5v5" and the interface shows "5 on 5".
- **Command order.** The engine needs the log oldest first. The controller sends it that way.
- **Style order.** The franchise page has its own build, because building all pages together moved the 2.0.0 styles out of order.
- **Watching on the page thread.** The slowest step was 4.3 ms and the page held 138 fps on this PC, so watched games stay on the page thread. Results run in workers.
- **Waivers stopped the calendar.** A player on waivers counted against the roster limit, and could not clear until the next day. They no longer count.
- **Old careers.** `franchise/upgrade.mts` brings a schema 1 career to schema 2 when it is opened. The change is written with the next save. Affiliates join at the next training camp.

## Open

- **Two careers.** The earlier `src/renderer/career` page and the franchise do not share saves. Both still open. Decide which one the standalone product keeps.
- **An old career cannot go back.** After schema 2 is saved, earlier builds refuse the career. Export a copy first if you want to keep using one.
- **Merging later.** `package.json`, `src/main/desktop.cjs` and the `build` script changed on this branch.
- **Installer.** `packaging/package_windows.py` was not run in full. It needs `.venv`, the OCR files and `release/extra`, which this worktree does not have. The app folder it stages was tested instead.
