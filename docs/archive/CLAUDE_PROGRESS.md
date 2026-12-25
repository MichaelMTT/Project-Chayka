# Frontend and franchise progress

> Engine 0.3.0 and later work: read [JSIM_HANDOFF.md](JSIM_HANDOFF.md) first. The text below predates it.

Worktree `BlueLine-Frontend`, branch `local/franchise-interface`, based on `local/match-centre` at b6fb788. Codex's `local/simulation-engine` (896e085, engine 0.2.0) is merged in and unchanged. Nothing is pushed.

## Start it

- `Launch Franchise.cmd`, or `npm run franchise`, builds and opens the app.
- `npm run franchise:web` serves it at `/franchise.html` for development.
- `npm run standalone` and `npm start` still open the earlier career page and the 2.0.0 companion.

## What works

| Area | State |
| --- | --- |
| Match Centre | Overhead rink, jersey numbers, names, puck trail, passes, shots, four cameras, scoreboard, play-by-play, box score, lines with energy, penalties, goal banner, automatic and chosen replays, intermission and final reports |
| Viewing | Full match, comprehensive, extended and key highlights, goals only, instant. 1x to 120x |
| Coaching | Ten tactics, lines, pairs, power play, penalty kill, matchups, player instructions, goalie, empty net, timeout. Every control sends a contract command |
| Franchise | League setup, roster import (JSON, CSV), rosters, contracts, buyouts, cap, trades with counter-offers, incoming offers, waivers, free agency, scouting, draft, development, staff, calendar, standings, playoffs, statistics, history, awards |
| Analytics | Shot map, expected goals, momentum, heatmap, passing network, line and goalie tables, season tables for players, goalies and clubs. Shots and goals open a replay during a match |
| Saving | IndexedDB on this computer. Career export and import. The user's own games keep their setup and commands, and replay from them |

## Layout

- `src/renderer/sim/engine` contract and `liveEngine.mts` (shared with Codex), registry, worker pool. New games always run on `liveEngine`. `preview.mts` stays registered by id and version, so games recorded on it still open, with a label.
- `sim/match` playback, controller, rink, coaching. `sim/franchise` league rules as plain functions with no React. `sim/analytics`, `sim/pages`, `sim/ui`.
- `vite.franchise.mjs` builds the page into `dist/franchise`. In a shared build Vite reordered the styles.

## Checked on 24 December 2026

- 128 JavaScript tests pass. 14 are new and run the contract against both engines. The Python tests were not run: this worktree has no `.venv`, and no Python file changed.
- Packaged page in Electron 45 on this PC: 141 to 144 fps in a match at 1920x1080, 2560x1440 and 1024x700. No page overflows sideways at 2560x1440 or 1024x700.
- An 82-game season for 32 clubs takes about 32 seconds. The page held 127 fps meanwhile, and Stop took 0.14 seconds.
- A coached game was recorded, survived a reload and replayed to the same score.
- Trade, draft, free agent signing, keyboard control and both launch flags were run in the app.

## Not checked

- The Windows installer build, screen readers and other PCs.
- A career longer than one season on the live engine. Five seasons ran on the stand-in engine.
- Injuries, because the live engine does not report any.
