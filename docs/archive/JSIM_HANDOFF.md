# Handoff for jsim19: Blue Line without the base game

Written 24 December 2026. Branch `michael/franchise-engine`, based on v2.0.0 (`e60c4bf`). It is not merged into `master` and is not a release.

## Goal

Run a whole franchise inside Blue Line: leagues, games, coaching, seasons. Nobody should need NHL 27 installed. The save companion must keep working beside it.

## What is here

- **Match engine**, Blue Line Live 0.3.0: `src/renderer/engine/live.mts`, reached through `src/renderer/sim/engine/liveEngine.mts`. Read `docs/ENGINE_API.md`.
- **Franchise and Match Centre**: `src/renderer/sim`. Generated leagues need no game files.
- **Old engines** 0.2.0 and preview stay registered so old recordings open.

Run it with `npm ci`, then `npm run franchise`. `npm start` still opens the companion, which needs the Python setup in your v2.0.0 handoff.

## State of the checks

| Check | Result |
| --- | --- |
| Engine games, 0.3.0 | 10,500 games, 0 failed: 6,000 league, 3,000 mixed-strength clubs, 1,500 playoffs. See `docs/validation` |
| Recorded games | All 15 replay the same |
| JavaScript tests | 181 of 181 passed before the last commits. **Not run again on the final code** |
| Python tests | 225 passed, 8 skipped, 1 failed. The failure needs Windows symlink rights |
| Packaged app | A career started, a coached game finished, and the career survived a restart. Recording that game and replaying it were not confirmed there. The full installer was not built |

League games, both clubs combined. The 0.2.0 column used 2,624 games.

| Per game | 0.2.0 | 0.3.0 |
| --- | --- | --- |
| Goals | 6.61 | 5.84 |
| Shots | 62.5 | 54.4 |
| Hits | 151 | 47 |
| Giveaways / takeaways | 376 / 376 | 20 / 18 |
| Assists per goal | 0.69 | 1.53 |
| Draws taken by centres | 4.5% | 91.7% |
| Save percentage | .900 | .902 |
| Power play | 19.3% | 22.1% |

These numbers are not compared with NHL 27 or the real league, so do not claim they match either.

## Check first

1. **Salary cap, half fixed.** `fitCap`, `waive` and `upkeep` in `sim/franchise/season.mts` keep computer clubs under the cap. Camp is fixed: `node scripts/careerlab.mjs 3 6 --from=102` now reports 0 problems in 18 seasons, down from 3. During the season, seed 104 still had a club over at three monthly checks, by 0.7, 5.2 and 1.1 million (`overInSeason`). Possible cause, not confirmed: injury relief ends between a club's games, and the cap is only checked on game days. Find the cause, fix it and add a test.
2. **`docs/validation/careers-0.3.0.json` is from before that fix.** It also skipped the statistics checks for 6 of 36 seasons. The script is fixed. Run it again.
3. Run `npm run build` and `npm run test:js`.

## Findings from NHL 27

Labels: **seen** was observed directly, **inferred** is a guess from shape or names.

- Seen: `simengine.brk` holds the simulation tuning. In the Patch archive it is in `nhl_installpackage_00/cas_09.cas` at 0x2b327a4, 7,198 bytes, uncompressed. The Data archive has an identical copy in `cas_26.cas`.
- Seen: it has 35 tables with packed IDs and 8 or 16-bit values. The names are not decoded.
- Inferred: table 28, fields 14 to 31, looks like scoring chance by rating gap, in three sets for Low, Medium and High shooting percentage. Table 8, fields 0 to 3, looks like rest and fatigue.
- Seen: in 246 simulated games, home clubs won 50.8% and ratings explained little of the result (R² about 0.03). Our league games give the home club 53.7%.
- Seen: three simulations from linked copies of one day gave 29, 24 and 26 goals over four games, so results vary. What seeds them is unknown.
- Unknown: the formulas, whether an edited file loads, and how chemistry, tactics or morale count.

Use these as things to measure and compare. Write our own rules and values. Do not commit game files, extracted tables, decompiled code, logos, photos or saves.

## Suggested work, in order

1. Do the three checks above.
2. **Calibrate from results.** Collect box score totals from your own simulated seasons in the companion. Compare goals, shots, power plays, overtime, home wins and rating effect with `scripts/simlab.mjs`. Save only totals. Agree the targets with Michael: NHL 27's weak rating effect may not be what we want.
3. **Version engine changes.** Before changing how games play, copy 0.3.0 to `sim/engine/frozen`, register it in `registry.mts`, and raise the version. Keep the recorded games passing.
4. **Bridge the companion.** Write an exporter from its `League` type (`src/renderer/types.ts`) to the `RosterFile` format in `sim/franchise/importer.mts`. Someone with a save can then bring a league in. It must stay optional and local.
5. **One app.** Offer the standalone franchise from the start menu, and make it work with no save, game folder or Python service. It currently opens with `--franchise`.
6. Decide with Michael whether to retire the older career page in `src/renderer/career`.

Known gaps are in `docs/INTEGRATION_ISSUES.md`. `CLAUDE_PROGRESS.md`, `ENGINE_REQUESTS.md` and `FRONTEND_REQUIREMENTS.md` still describe engine 0.2.0. Where they differ, trust this file and `ENGINE_API.md`.

## Prompt to paste into Claude

> I am jsim19. In my blue-line checkout, fetch `michael/franchise-engine` from MichaelMTT/blue-line and create `jsim19/engine-merge` from it. Read `docs/JSIM_HANDOFF.md`, `docs/ENGINE_API.md`, `docs/INTEGRATION_ISSUES.md` and `CONTRIBUTING.md`. The goal is to run a full franchise in Blue Line without NHL 27 installed, while the save companion keeps working. Start with "Check first": run the build, the JavaScript tests and the career lab, then tell me what passed and failed. Fix the clubs that still go over the salary cap during a season, and add a test. Then propose a plan for calibrating the engine against my own NHL 27 results and connecting the companion, and wait for my OK. Use our own rules and values. Never commit game files, extracted tables, decompiled code, saves, logos, photos or credentials. Freeze engine 0.3.0 before changing how games play. Keep progress in `docs/jsim19-progress.md`. Push only to my branch, open a pull request into `michael/franchise-engine`, and never push to `master` or publish a release.
