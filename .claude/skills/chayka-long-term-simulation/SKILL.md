---
name: chayka-long-term-simulation
description: Use to check that careers hold up over 5, 10, 25 or 50 seasons, or that they stay fast and small.
---

# Long term simulation

- `node scripts/careerlab.mjs [careers] [seasons] --clubs=8 --workers=8 --out=docs/validation/<name>.json` plays on the live engine and checks rosters, cap, lines, schedule and saving after every season. `bad` must be empty.
- `node scripts/leaguelab.mjs [careers] [seasons] --limit=<seconds>` measures contracts, ages and trades at full size. The default limit is 60 seconds for each career.
- Look at trends, not one season: average overall, players rated 90+, payroll, goals, different champions, `saveMB`.
- Use at least 4 careers before calling a difference real. Run anything over a minute in the background.
- Results are in `docs/TESTING.md`.
