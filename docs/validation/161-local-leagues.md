# Local leagues and prospect production (#161)

## Two sources

- In League → Other leagues → Prospect leagues, choose **View local leagues** after selecting a local folder in Settings. The extra view reads the existing player and team tables on demand. It is read-only. A missing folder leaves the existing prospect leagues available.
- The junior and college panel on career player profiles uses current and archived career lines. Unsigned picks keep their existing identity, rights and club links. A similar name in the folder cannot override them.

## Local input and simulation

The adapter uses team_id, name and league on clubs, and game_id, first_name, last_name, birth_date, position, team, league and the optional legend flag on people. Each source ID is scoped to its type and folder. League labels map to supported regular competitions. Link a player only to one unambiguous normalized league and club name. Reject conflicting IDs, duplicate identities, invalid positions and invalid dates. Require 2–64 populated clubs before removing exact career name and birth-date matches. Only the selected player needs a photo lookup. There is no new file crawler.

Rebuild one competition through the career date on demand. Use a separate seed per fixture derived from the career seed, season, competition, date and participants. Play each pair twice with byes when needed from October 7 through March 28. The schedule and results are fictional. Players are sampled uniformly within skater and goalie pools. Anonymous slots fill vacancies, so named skater goals can fall short of club totals. These lines cannot estimate talent or development.

The current folder supplies a static snapshot reused each season. Replacing it or changing career overlap can change the displayed player lines. There is no historical external roster, age-out logic, recruitment, transfer or playable club. Real cross-league rights, contract continuity and returns remain a separate #162 gate.

## Reading a career trend

Compare the two latest consecutive seasons in the same known league. For each season compare points per game or save percentage with the pooled rate of at least three other saved players of the same October 1 age and current position group. Require confirmed birth dates, at least a quarter of that league's schedule and, for goalies, at least 150 shots and recorded goals against. Show unknown when coverage falls short. Compare changes in gaps at the displayed precision.

These are descriptive sample thresholds. Saved peers may be incomplete, and usage, earlier positions and opponent difficulty are unavailable. There is no cross-league equivalence or inference of skill growth. Any future change to development needs paired calibration across ages, roles, schedules and league transitions first.

## Reproduce with fictional inputs only

```sh
node --test --test-concurrency=1 --test-reporter=spec tests/js/backgroundIndex.test.cjs tests/js/backgroundRounds.test.cjs tests/js/worldProgress.test.cjs tests/js/portrait.test.cjs tests/js/prospectLists.test.cjs tests/js/unsignedPicks.test.cjs tests/js/world.test.cjs tests/js/openEverybody.test.cjs
npm run build:game
npx --no-install electron tests/electron/backgroundLeagues.cjs
```

The Electron check uses a temporary profile, fictional tables, a generated career and a seeded prior season for the peer comparison. It opens the league view from Continue, checks layout at six widths from 1024 to 5120, reopens the standings and finds a prospect, an unsigned pick and a goalie via player search at 1440. It checks the unsigned Statistics tab and the single-season goalie fallback. This is a renderer smoke check, not a multi-season career balance test.
