# Prospect development in real careers

Open a draft prospect, an unsigned rights holder's player profile or a signed player aged 24 or younger and select Development. The status, signing deadline and playing club have separate sources. A club holding rights does not establish where a prospect plays.

## Hockey World integration

Use src/renderer/sim/franchise/prospectDevelopment.mts with the parent career and the background source from useArt. All exports are read-only. The real-career path does not use generated league names.

- Build one resolver with `const resolve = prospectAssignments(l, source)` per render. Its cache belongs to one career date, roster and folder. Recreate it when any of those changes.
- `resolve(p)` returns a nullable ProspectAssignment. The league and club strings are canonical names. leagueId and teamId identify the local field and club. A null ID means there is no field to open. line is the simulated WorldLine or null. teamGames is a team opportunity denominator, never the player's GP.
- `prospectDevelopment(l, p, source, resolve)` returns a nullable ProspectDevelopment. Read holder, deadline, recommendation, range, confidence, camp, last, movement, draft, sinceCamp, change, rateNote and rows. Use the selected player's report for the detail pane. Keep the current generated-career path for older and custom worlds.
- `developmentSeasons(l, p)` reads saved regular-season NHL and AHL results. The report also includes explicitly linked current background production. Rates require two adjacent seasons in the same league with at least ten games apiece and at least 150 shots for goalies. The rules are presentation thresholds, not league rules or conversion factors.

## Evidence boundaries

An unsigned link requires career_id, career_player_id and career_season in the local player table, plus the same confirmed birthday, normalized name, position and a unique recognized team. The included preview CSV lacks those link columns. Its unsigned prospects therefore show an unknown playing assignment. No folder or save is rewritten. A linked row stays in its own league simulation once through eligibleBackground, using the same line on both screens. Without retained earlier background results, no year-over-year scoring comparison is available for those players.

Run tests/js/prospectDevelopment.test.cjs with node --test for three seeds, rights transfers, older records, a season-linked junior example, goalie samples and camp movement. Electron tests/electron/developmentReport.cjs takes an asset folder and a private preview directory with pack.json. It creates a disposable profile and saves captures under development-shots. Optional goalie and unsigned views require an eligible player in that career.
