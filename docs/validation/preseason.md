# Training camp and roster reviews

A new standard career starts with the same signed rosters and assignments as the supplied or generated league. New challenge scenarios, historical scenario fixtures, saved and imported careers retain their own dates. The standalone exhibition button still creates a single game. At the next annual camp the previous exhibition book closes. Later camps use the regular calendar by default. Before the first exhibition date, Roster → Ask the assistant offers four games when the dates fit the existing schedule. Choosing them leaves opening night, the regular schedule and the initial random state intact. Advancing without them skips the exhibitions.

## Dates and scope

- [New York's camp announcement](https://www.nhl.com/rangers/news/rangers-announce-2026-27-training-camp-roster-and-schedule) places its 2026 camp opening on September 16. This is the simulation's common report date.
- The [NHL preseason](https://www.nhl.com/news/2026-2027-preseason-nhl-schedule-to-begin-september-19-2026) ran September 19–26. The [regular season](https://www.nhl.com/news/nhl-announces-2026-27-regular-season-schedule) opened September 29. The game simulates four opponents per club with two home dates and two away dates, on September 19, 21, 24 and 26. This yields 64 games for 32 clubs. The official 65-game slate included special arrangements. Split squads, travel and venue exceptions are outside this model.
- The regular schedule retains all generated matchups, the configured game count and the final date. Other generated years use the existing September 20 camp and October 7 opener with four exhibitions between them.

Set lines or use Roster to review assignments and waivers. The existing roster and payroll rules apply to exhibition lineups. There is no expanded camp roster exemption. Advance to opening night stops there before any regular games. Injuries, fatigue and line familiarity carry over. Exhibition box scores and preseason leaders are separate from standings, awards, NHL player totals, career records, promises, suspensions and gate receipts.

Schema 17 accepts earlier careers without creating exhibitions. Tests in `tests/js/preseason.test.cjs` cover generation, old saves, damage, watched and simulated games, roster checks, rest and the regular-season transition. After building, `electron tests/electron/preseason.cjs` uses a disposable profile to create a career, check the calendar and continue twice. With a supplied folder argument, it uses that local folder without taking pictures.

## Reading the camp report

Roster → Ask the assistant compares current lineup players with eligible alternatives. These are suggestions. The existing assistant toggle governs automatic roster repairs. Signings and waivers still require approval. The floor warning compares available places with cap charges from healthy affiliate recalls and does not assume that the team can fill the gap.

Player Overview shows the club's recorded exhibition appearances and current or prior-season usage. Exhibition stints are tracked from the first game filed by this version. Older undated totals stay in the exhibition book and do not become attributed staff evidence. A short sample by itself never establishes NHL readiness.

An observed NHL role requires ten games at ten minutes per game for a skater, or eight games and 160 shots faced for a goalie. A low-confidence AHL review requires 15 games at 13 minutes, or 12 games and 240 shots faced. These are review thresholds. They do not project a debut, grant a recall, establish draft eligibility or change player ratings. Prospect viewings need recent filed reports. An AHL-only deal cannot support an NHL recall. No professional tryouts or roster exemptions are added.
