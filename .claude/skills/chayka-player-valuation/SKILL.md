---
name: chayka-player-valuation
description: Use when working on goals or wins above replacement, the Value tab, or anything that uses those numbers.
---

# Player valuation

Read `docs/PLAYER_VALUATION.md`. Code: `src/renderer/sim/analytics/value.mts`.

- The model reads statistics only. Never add a rating to it.
- Parts must not count the same goal twice, and must add up to the club's result.
- Show the error next to the value. Do not rank players closer than it.
- After any change to `model`, raise its version and run `node scripts/warlab.mjs --out=docs/validation/war-<version>.json`. The swaps test matters most: goals lost on the ice against goals the model claims.
- A part without data is left out and named in the document.
