# Persistent draft cohorts · #303, phase one

## Handoff to #304

Use **prospectBoard(league, year)** from franchise/prospectBoard.mts for year-specific rows. Pass true as a third argument only to inspect excluded identities and the linked NCAA directory. Select **selectProspectRanks(rows, year, view)** from franchise/prospectRanks.mts for org-top-100, public-top-100 or all-eligible. The default order is ascending organization rank with unranked players last. Filter after ranking. A null rank means unranked, never zero. Do not resort by underlying talent.

- Each row carries id, year, name, position, team, league, eligibility, orgRank, publicRank, confidence and rankMovement. Eligible, watchlist-only, unknown and ineligible are separate from rank. A current prospect's next draft depends on going unselected. Do not treat a future watch as current availability.
- Link a career player via league.players[row.id]. Unresolved directory keys are external listings only. Do not issue a draft or signing action using a directory key. The same player can change leagues without changing career ID.
- draftYear(league) advances in July. The lookup extends through league.season + 3 and rolls forward at camp. Organization ranks require positive coverage and a recorded scout observation. observedOn dates the latest non-pro draft observation. Confidence uses report age, agreement and recorded coverage. No scores, potential or player object leave this read model. Movement stays null until comparable snapshots exist.
- publicRank orders only the covered eligible subset. Call publicCoverage on the full board for the selected year before filtering. Show covered out of eligible with asOf and source (ncaa-d1-snapshot or career-results, otherwise null), mark null ranks unranked and keep Own Scouts and All Eligible reachable even when the public list is empty. Never label partial coverage as a comprehensive top 100. Real competition schedules can rebuild from current rosters, so exclude reconstructed production until dated observations survive transfers and reloads. This is a modeled public production list, independent of team opinions, hidden grades and mock picks. Players without sufficient evidence stay unranked. The supplied season has only two qualifying NCAA prospects on December 31, 2026. Keep those results dated through the offseason and discard them when the season changes.
- Compare points per game among forwards or defencemen and save rate among goalies within each league. Generated competitions require a quarter schedule, at least 150 shots for goalies, and three other qualifying players within a year of age. The dated D1 skater snapshot requires nine games, complete scoring totals and three classmates at the same position group. Shrink relative performance toward average for small samples. This initial model does not estimate league strength or future NHL performance.
- Search and player previews share draftLabel. Use prospectDraftYear for a numeric year or null if unconfirmed. A player under the draft age stays watchlist-only for earlier years.

## Evidence checked 2026-12-31

The supplied 2026 start adds six verified identities before their respective drafts. The existing college keys and exact school/name match the two bundled rows. Other verified names are matched by birth date with explicit alias handling. A prior career identity wins over creating another. No scouting grades, public rankings, portraits or private source files are imported. Ratings and development are simulated. RD is a simulation slot for a right-shot defenceman.

| Player | First year | Identity and current affiliation |
| --- | --- | --- |
| Landon DuPont | 2027 | [Michigan](https://mgoblue.com/sports/mens-ice-hockey/roster/landon-dupont/28335), [NHL Central Scouting coverage](https://www.nhl.com/news/landon-dupont-central-scouting-preliminary-players-to-watch-2027-nhl-draft) |
| Sammy Nelson | 2027 | [Notre Dame](https://fightingirish.com/news/2026/11/30/nelson-and-quinlan-selected-to-us-national-junior-team-preliminary-roster), [NHL](https://www.nhl.com/news/topic/nhl-draft/sammy-nelson-emerging-as-player-to-watch-for-wjc-2027-nhl-draft). September 19 falls after the cutoff. |
| Dima Zhilkin | 2027 | [Saginaw](https://chl.ca/ohl/roster/34/88/single/), also Dimian, [Canada roster](https://www.nhl.com/news/topic/world-junior-championship/canada-2027-world-junior-championship-roster). A future commitment does not move him now. |
| Max Calce | 2027 | [Former name Penkin](https://www.adler-mannheim.de/aktuelles/2026/02/penkin-neuer-nachname-neuer-vertrag), [OHL import class](https://chl.ca/ohl/article/ohl-clubs-select-32-players-in-2026-chl-import-draft/), [Mannheim to Brantford, November 24](https://chl.ca/ohl-bulldogs/article/three-more-bulldogs-join-vilmer-salen-forsberg-in-being-named-to-2027-connor-mcdavid-ohl-top-prospects-game). |
| Maddox Schultz | 2028 | [Regina](https://chl.ca/whl-pats/players/30069/game_by_game), [NHL](https://www.nhl.com/news/maddox-schultz-talks-playing-for-canada-at-world-junior-championship). Watch only in 2027. |
| Madden Daneault | 2029 | [Kelowna 2026–27 roster](https://chl.ca/whl-rockets/roster/), [Canada White](https://chl.ca/whl-rockets/article/daneault-named-to-canada-u17/), [Rockets recall](https://chl.ca/whl-rockets/article/rockets-recall-daneault-nov-7/). May 7, 2011 birth date sets the first draft year. The 2026 recall establishes affiliation. The under-16 skater remains searchable and on the watchlist, outside the regular WHL roster until the eligible season. |

[Caleb Malhotra](https://www.nhl.com/news/2026-nhl-draft-1st-round-pick-signings-tracker) is a 2026 Vancouver selection. College participation does not remove his rights.

## Snapshot audit

The bundled [Magisterial](https://magisterial.ai/docs) listing contains 1,716 Division I and 2,867 Division III players. Four previously linked rights holders are excluded and two first-time candidates are verified. The remaining 4,577 have unknown eligibility in this feed. There is no private enrichment dependency.

Local roster metadata inspection found 5,051 indexed records. The table counts **birth cutoff only**, before identity, rights, season or other eligibility checks. It does not confer draft or signing authority.

| Listing | Rows | 2027 | 2028 | 2029 |
| --- | ---: | ---: | ---: | ---: |
| OHL | 548 | 117 | 43 | 1 |
| WHL | 551 | 102 | 28 | 5 |
| QMJHL | 375 | 59 | 13 | 1 |
| Liiga | 534 | 9 | 4 | 0 |
| DEL | 358 | 3 | 0 | 0 |
| Czech Extraliga | 361 | 4 | 0 | 0 |
| ICE | 330 | 1 | 0 | 0 |
| National League | 404 | 1 | 0 | 0 |
| SHL, Allsvenskan, ECHL, PWHL | 1,590 | 0 | 0 | 0 |
| Total | 5,051 | 296 | 88 | 7 |

No 2030 first-year matches in this sample. No new provider imports. Further intake requires permission for offline distribution and verified identity, rights and eligibility.

## Rules and limits

[2026–30 CBA](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=34), Articles 8.4, 8.6, 8.9, 8.10 and 10.1(d). The first draft uses age 18 by September 15 inclusive. Never-picked North American participants age out at 21 by December 31 after the qualifying season, otherwise 22. The simulation approximates that participation through the verified cohort's league path and assigned junior or European routes for fictional players. It does not adjudicate actual full-season exceptions, every territorial case, pre-2026 redraft or extended college rights. No automatic passed-over summer signing exception.

On career entry, the current class and its observations survive. An active draft receives no extra entrants. Two future cohorts use a separate seeded stream and appear in league rosters where age permits. The annual intake adds the next distant class. The existing save fields hold identities, draft results and observations. Residual fictional depth rotates by cohort and remains display-only. A pre-upgrade July cannot restore knowledge already erased. No historical draft is rebuilt. Headless callers should use openCohorts after creating or loading their league, as the native store and career lab do.

Run node scripts/verify-cohorts.mjs for fresh and upgraded calendar paths through 2030 with quick game results. Run node scripts/careerlab.mjs 6 4 --workers=5 for live games. The disposable native harness tests/electron/collegePool.cjs accepts the local assets directory, v1.0.4 renderer HTML, candidate renderer HTML and optional --fresh.
