---
name: chayka-simulation-calibration
description: Use when scoring, shots, save percentage, home advantage, ratings spread or lineup ratings look wrong, or after any engine or rating change.
---

# Simulation calibration

Targets and current numbers are in `docs/SIMULATION_REALISM.md` and `docs/validation/nhl27-targets.json`.

- `node scripts/tunelab.mjs [games]` compares the engine with the targets. `scripts/simlab.mjs` gives season totals, `scripts/effects.mjs` the effect of one change.
- Goals vary by about 2.3 a game for each club. 400 games give a margin of about 0.23 goals. Do not tune to less than the margin.
- Lineup targets, pay, growth, draft classes, abilities and the import scale are all in `src/renderer/sim/franchise/scale.mts`. They are in quality, not in the rating people see. `src/renderer/engine/curve.mts` turns one into the other: rules compare `quality(p)`, pages show `overall(p)`. Changing the curve needs a new engine version and a new conversion of saved careers. `season.mts` still holds the limits at which unsigned players stop.
- `node scripts/supplylab.mjs` shows in ten seconds whether drafts bring the same depth a new league starts with. Try values with `--draft.top=30`. Then run leaguelab for 31 seasons, because clubs and retirement move the lines by up to a point.
- `node scripts/starlab.mjs` shows in a minute how many stars and regulars draft classes bring. `scripts/leaguelab.mjs` has the average of each line and the origin of the stars.
- For a change that should alter nothing, compare a hash of whole careers with the same seeds before and after. Types and tests do not catch everything.
- Never judge scoring by `scripts/quick.mjs` or the preview engine.
- Save the result file in `docs/validation/` and update the document with seed, games and version.
