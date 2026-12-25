# Contributing

1. Follow the [team plan](docs/TEAM_PLAN.md): one version, one branch `<you>/<version>-<topic>`, one pull request. Start from your last branch if it is not merged yet.
2. Put code where the [architecture](docs/ARCHITECTURE.md) says it belongs. Keep one page or component per file and keep `models` free of React.
3. Run `npm run typecheck`, `npm run test:js` and `npm run smoke`. Changes to the save tools also need `npm run build` and `npm run test:python`. Pull requests run the same checks.
4. Open a pull request with what changed, how you tested it and what you could not test.

## Rules for the NHL 27 save tools

- Never commit saves, game assets, player photos, credentials or machine paths.
- Run write tests on disposable slots only. Do not weaken the revision, checksum, backup or idle-process checks.
- Do not add a native write without a verified field mapping and an in-game load, save and reload.
- Show unavailable data as unavailable. Label anything Blue Line calculates.

## Vendored parser

`vendor/` tracks [nhl27-savegame-editor](https://github.com/Bobic1983/nhl27-savegame-editor) at `998e69b`. These files were changed here. Reapply the changes after an upstream update.

| File | Change |
| --- | --- |
| `editor/nhl_lz4.py` | Copies LZ4 matches in slices, inlines the xxHash rounds, remembers decoded blocks and checksums by content, and can skip the slowest same-size searches |
| `editor/nhl27_layout.py` | New. Writes each save record in one piece |
| `editor/nhl27_profile.py` | `one_piece_writes` uses that layout when a change does not fit in place. Quick packing runs before the slow searches |
| `editor/nhl27_profile.py`, `editor/nhl27_teams.py`, `editor/nhl27_arena.py` | Skips offsets that cannot hold a record before decoding text |
| `tools/nhl_db_schema.py` | Computes CRC-32/MPEG-2 through `zlib` |

The scanning changes affect speed only, and `tests/python/test_save_scanning.py` pins the results. `tests/python/test_layout.py` covers the one-piece layout on a synthetic split save. To repeat the real exports, set `BLUE_OFFICE_SLOT` to a split and a one-piece slot in a `blueline-` trial folder, separated by `;`.
