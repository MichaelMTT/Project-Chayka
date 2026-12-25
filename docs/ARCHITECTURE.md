# Architecture

One React page with the whole game in it, shown by Electron. Match simulation runs in web workers. The rules are plain TypeScript modules without React or browser calls, so Node runs them directly in tests and labs.

```
src/main/chayka.cjs            window, single instance, network blocked
src/renderer/sim/
  entry.tsx, App.tsx           start-up, navigation, top bar
  pages/                       one file per page
  ui/                          store.ts (all UI state), tables, inputs, line editor
  franchise/                   the game's rules. No React
  engine/                      engine contract, registry, workers, frozen versions
  match/                       2D viewer and match controls
  analytics/                   charts and the value model
src/renderer/engine/live.mts   the current match engine
```

Everything else in `src/renderer` and `src/main`, and all of `python`, `automation` and `vendor`, belongs to the optional NHL 27 save tools. The game does not import from them, except for the shared stylesheets, `components/SortHeading` and `models/format`.

## State and changes

A career is one `League` object (`franchise/types.mts`). A rule is a function that takes a league and returns a new one, or throws an `Error` whose text is shown to the player. `act()` in `ui/store.ts` runs one, saves the result, or shows the reason. A failed rule leaves the career as it was.

Randomness comes from `roll(l)`, which stores its state in the league. Fixed personal traits come from `trait(id, salt)`. **Never use `Math.random` or the clock in `franchise/` or an engine.**

| Question | The one place that answers it |
| --- | --- |
| What does a club pay | `payroll` in `market.mts` |
| What is a rating worth | `curve.mts` in `src/renderer/engine`. Rules compare `quality(p)`, pages show `overall(p)` |
| What counts as good, paid or promising | `scale.mts`, in quality |
| How many games has a player played | `careerGames` in `core.mts` |
| Is a trade legal, and what happens in it | `project`, `judge` and `swap` in `market.mts` |
| Does a clause stop a move | `clauseStops` in `clauses.mts` |
| Are lines legal | `lineProblems` in `lines.mts` |
| What happens on a day | `advance` in `season.mts` |
| What does a deal look like in text | `dealText` in `market.mts` |

## Engines

`engine/contract.mts` defines what an engine receives and returns. `engine/registry.mts` chooses one. The live engine is the default. For an experiment, pass another one to `registerEngine` in `entry.tsx`. The interface marks results from the preview engine as not validated. See [ENGINE_API](ENGINE_API.md).

## Saving

IndexedDB `project-chayka`, in the app's own data folder:

- `careers`: one record for each career, written after every change in one transaction, so a crash leaves the old or the new one.
- `games`: what is needed to watch your own games again.
- `backups`: a copy for each new month and phase, before a file replaces a career, and before a restore. The newest six stay, plus the last one of up to four earlier seasons (`backups.mts`).

`checkLeague` in `storage.mts` refuses damaged data. `upgrade.mts` brings old formats up to `SCHEMA`. A damaged career is still listed on the start page, with its copies.

**When you change the saved format:** raise `SCHEMA`, add a step in `upgrade.mts`, check it in `checkLeague`, and test an old career.
