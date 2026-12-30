# Migration

Where Project Chayka came from. The source is the private repository `MichaelMTT/blue-line` and its worktrees, with much of the work by its collaborator jsim19. The originals were only read. Nothing there was changed, moved or deleted.

## Starting point

Tag `baseline/blue-line-3ad6290` is branch `michael/standalone-app` with its full history, 146 commits. It already contained every branch below except the four in the next table.

| Source | Last commit | What it brought |
| --- | --- | --- |
| `master` | f0580b5 | Save companion, editors, importers, tests, packaging |
| `local/simulation-engine` | 896e085 | Match engine |
| `local/match-centre` | b6fb788 | 2D viewer |
| `local/franchise-interface`, `michael/franchise-engine` | in the baseline | Franchise rules and pages |
| `jsim19/engine-merge` and jsim19's pull requests 1 to 14 | in the baseline | Salary cap, contracts, lineup checks, calendar research, career reports |

## Kept as branches, not merged

| Branch here | Commit | What it is | Why not merged |
| --- | --- | --- | --- |
| `archive/companion-uncommitted-wip` | a81278f | Uncommitted early prototype found in the main checkout | The baseline replaced it |
| `archive/research-simlab` | efc71d4 | Early simulation research, 2 commits | The current labs replaced it |
| `archive/release-v1.4.1` | 50ec0ab | Release branch, 2 merges | Same content is in the baseline |
| `archive/jsim19-v130-testing-review` | 89b88b9 | jsim19's 1.3.0 test review | [Archived review](https://github.com/MichaelMTT/Project-Chayka/blob/a205f4ab7e6f6e35fd5cc80f74ea97435935cbb6/docs/archive/jsim19-v1.3.0-testing-review.md) |

## Where things are now

| Part | Place | State |
| --- | --- | --- |
| Franchise, pages, viewer | `src/renderer/sim` | **The game** |
| Match engine | `src/renderer/engine/live.mts` | **The game** |
| Earlier engines | `src/renderer/sim/engine/frozen` | Kept so old recordings open |
| Older career page | `src/renderer/career`, `match.html` | Kept for its tests. Not in the package |
| Labs | `scripts` | In use |
| Session logs | [Archive at beta.38](https://github.com/MichaelMTT/Project-Chayka/tree/a205f4ab7e6f6e35fd5cc80f74ea97435935cbb6/docs/archive) | History only |

## Blue Line history

Commit `2cdf630` contains the Blue Line companion, its documentation and the NHL 27 save importer.

## Changed names

- The start file is `src/main/chayka.cjs` instead of `desktop.cjs`.
- The database is `project-chayka` instead of `blue-line-franchise`, in a new data folder. To move a career, export it in Blue Line's settings and import the file.
- The names inside files stayed: roster format `blue-line-roster`, career ids `bl-…`, engine id `blue-line-live`.

## Checked

- History was searched for saves, databases, archives, installers, pictures and keys before the first push. None were found.
- Before any change, the baseline had 211 of 211 JavaScript tests passing, and 225 Python tests with 8 skipped. One Python test failed because this Windows account may not create symbolic links.
