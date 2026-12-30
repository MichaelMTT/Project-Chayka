# Player abilities on roster import (#160, #238)

Base 9378c12, live engine 0.29.0. This change affects fresh roster inputs, new player generation and future annual reviews. No engine, frozen recording, rating, migration or staff badge changes.

## Import and replay checks

Run `node --test tests/js/importAbilities.test.cjs tests/js/abilityFit.test.cjs tests/js/players.test.cjs`.

- Export a default seed 100 league and give each centre Burst 3, Burst 1, Reflexes 3 and Faceoff ace 2 in that order. Previously p107 started with effective bonuses 4, 11 (unusable goalie skill) and 0. The importer now reports duplicates and position conflicts and produces 11, 0 and 7. The test compares the import RNG state and p107 ratings with a valid control.
- JSON v1 and v2 accept distinct position-eligible abilities in first-valid order. Duplicate keys retain the highest valid tier. Invalid keys, positions for a skill and tiers generate row notes. Omitted abilities retain default generation. Explicit empty lists stay empty. CSV has no ability column. The app has no XML roster entry point.
- Check all six positions through fresh league creation, career validation and JSON re-export. The eligible sets currently contain 13 for centres, 12 for wings, 10 for defence and 3 for goalies. These counts follow the skill definitions.
- In a hidden Windows Electron test with a disposable profile on the cb5b89a-based patch, a generated roster with all keys on each centre went through the import path and IndexedDB. After Continue, the Personality tab rendered all 13 eligible names for p1 in order. This used a test-only player navigation hook. The file chooser and small-window layout were not exercised.
- For exact-tick historical checks, `tests/js/replayLineup.cjs` clones the original league 100 opening setup from the receiver recording. This setup matched the previous generator after setting seed 7001. The career digest tests use the previous generation's initial tier rolls for players who now start above three. Their expected hashes and RNG values are unchanged.

## Generated sample

Default leagues with seeds 100, 5001, 2026 and 7001. Exclude retired players and the draft pool. Compare opening counts on 9378c12 and this change. Buckets use franchise quality, before rounding.

| Group | Players | Old count above three | New count above three |
| --- | ---: | ---: | ---: |
| Skaters below 76 | 2326 | 0 | 0 |
| Skaters from 76 to below 86 | 1704 | 0 | 51 |
| Skaters at least 86 | 256 | 0 | 75 |
| Goalies | 578 | 0 | 0 |

125 players started with four and one with five. The rating-based expected count for valuation is unchanged. Individual variation and rounding can take a player above it. Only eligible abilities receive tier draws. One immediate annual review on a copy of each opening league yielded 130 above three, including one at five. This exercises progression without a simulated season. Future reviews can consume additional random draws when a player earns another ability. The sample does not establish long-term league balance or scoring calibration.
