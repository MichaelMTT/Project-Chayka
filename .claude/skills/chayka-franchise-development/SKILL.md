---
name: chayka-franchise-development
description: Use when adding or changing a game rule: calendar, roster, waivers, draft, staff, morale, injuries or news in src/renderer/sim/franchise.
---

# Franchise development

- A rule takes a `League` and returns a new one, or throws an `Error` with a sentence the player can act on. No React, no browser calls.
- Randomness: `roll(l)`, `pick`, `bell` from `core.mts`. Fixed personal traits: `trait(id, salt)` from `form.mts`.
- Dates come from `seasonDates` in `season.mts`. `advance` runs the days.
- Other clubs follow the same rule. If the user is refused something, `clubs.mts` must be too.
- New saved fields need the save-integrity skill.
- Test with a small league: 8 clubs, 28 games, a fixed seed, as in `tests/js/rosterRules.test.cjs`. Then `node scripts/careerlab.mjs 6 4`.
