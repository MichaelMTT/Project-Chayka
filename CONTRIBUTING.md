# Contributing

1. Branch from the latest `master`. Name branches `<you>/<topic>`.
2. Put code where the [layout](README.md#layout) says it belongs. Keep one page or component per file and keep `models` free of React.
3. Run `npm run build` and `npm test`. Pull requests run the same checks.
4. Open a pull request with what changed, how you tested it and what you could not test.

## Rules that protect saves

- Never commit saves, game assets, player photos, credentials or machine paths.
- Run write tests on disposable slots only. Do not weaken the revision, checksum, backup or idle-process checks.
- Do not add a native write without a verified field mapping and an in-game load, save and reload.
- Show unavailable data as unavailable. Label anything Blue Line calculates.

## Vendored parser

`vendor/` tracks [nhl27-savegame-editor](https://github.com/Bobic1983/nhl27-savegame-editor) at `998e69b`. These functions were rewritten here for speed. Reapply the changes after an upstream update.

| File | Change |
| --- | --- |
| `editor/nhl_lz4.py` | Copies LZ4 matches in slices and inlines the xxHash rounds |
| `editor/nhl27_profile.py`, `editor/nhl27_teams.py`, `editor/nhl27_arena.py` | Skips offsets that cannot hold a record before decoding text |
| `tools/nhl_db_schema.py` | Computes CRC-32/MPEG-2 through `zlib` |

They change speed only. `tests/python/test_save_scanning.py` pins the results.
