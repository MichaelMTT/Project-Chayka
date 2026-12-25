---
name: chayka-player-development
description: Use when changing growth, decline, potential, abilities, breakouts, retirement or draft classes.
---

# Player development

- `src/renderer/sim/franchise/growth.mts` (five growth dates a year), `abilities.mts`, `form.mts`, `morale.mts`. Draft classes and scouting: `scouting.mts` and `create.mts`.
- The league's average and spread must stay level for decades. Check with `node scripts/leaguelab.mjs 4 10` and compare `grow20` to `grow37`, overall and the number rated 85 and 90.
- `docs/LEAGUE_BEHAVIOUR.md` and `docs/ABILITIES_AND_POTENTIAL.md` hold the rules and the measured numbers. Update both when a rule changes.
- A prospect's true rating never reaches the screen. Use `report` in `scouting.mts`.
