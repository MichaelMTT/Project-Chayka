---
name: chayka-roster-import
description: Use for roster files and CSV, reading or writing them.
---

# Roster import

- `src/renderer/sim/franchise/importer.mts` reads roster files (format id `blue-line-roster`). Files of version 1 are converted to the ratings used since 0.2.0. The game does not read saves of other games.
- Nothing is guessed. Unknown values stay out and a note says so. A bad record is reported with its name and the reason.
- The user must confirm they may use the data. Never commit or upload a roster of real people.
- Tests: `tests/js/franchise.test.cjs`, `ratingScale.test.cjs`.
