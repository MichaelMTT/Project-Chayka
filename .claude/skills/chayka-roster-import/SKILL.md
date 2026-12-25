---
name: chayka-roster-import
description: Use for roster files, CSV, careers started from an NHL 27 save, or missing and duplicate prospects.
---

# Roster import

- `src/renderer/sim/franchise/importer.mts` reads roster files (format id `blue-line-roster`). `fromSave.mts` turns what the save tools read into one.
- Nothing is guessed. Unknown values stay out and a note says so. A bad record is reported with its name and the reason.
- The user must confirm they may use the data. Never commit or upload a roster of real people.
- BL-002 (missing prospects) is open: it needs a report of source, league, rights holder, duplicates and dropped records.
- Tests: `tests/js/saveBridge.test.cjs`, `franchise.test.cjs`.
