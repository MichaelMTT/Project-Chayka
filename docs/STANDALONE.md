# Blue Line as one app

Branch `michael/standalone-app`. It joins v2.0.0, `michael/franchise-engine`, jsim19's salary cap fix (`jsim19/engine-merge`) and jsim19's calendar research (`docs/sim-events.md`).

## What changed

- **One window.** `npm start` opens the save menu as before. "Play without NHL 27" opens Blue Line's own franchise in the same window, and "NHL 27 saves" on its start screen goes back. The first setup screen offers it before asking for any folder.
- **No save tools needed.** If the Python service cannot start, the app opens the franchise instead of closing.
- **Start from a save.** "Play these rosters in Blue Line" reads a save and opens a new career with its 32 clubs, contracts, prospects and best free agents. `sim/franchise/fromSave.mts` does the conversion. The save is only read, and the players stay on this computer.
- **Growth on five days.** January 1, March 1, the end of the season, June 20 and training camp, in about the shares jsim19 measured in NHL 27. How much a player grows in a year is still Blue Line's rule. News lists who moved.
- **The cap rises.** After each final the cap, floor and minimum salary go up by a percentage set for the league, 4 by default. Careers made before this keep a fixed cap.
- The older career page is no longer in the menu. `npm run standalone` still opens it.

## What a save does not bring

The career starts on opening night of the save's season. Results so far, injuries, morale, staff, traded picks and lines are left behind. Draft classes are Blue Line's own. Only the 32 NHL clubs work, not custom leagues.

NHL 27 rates regulars higher and closer together (average 83.5, spread 4) than Blue Line (78.6, spread 6). The import converts them, or salaries, trades and scoring would all shift. The scale, the rating groups and what each potential label is worth are design choices from one save.

## Checks

- One test save: 1,820 players, no club over the cap, every club can dress. 1,700 engine games gave about 6.2 goals and 54% home wins. Two seasons rolled over on the preview engine.
- `docs/validation/careers-0.3.0-growth.json`: 4 careers of 5 seasons with 8 clubs, 3,533 games, no failures. Average overall rose from 79.1 to 80.2 in five seasons. It went from 79.0 to 79.8 in six before.
- In the app, on a copy of a test save: menu, import, career, back to the saves, companion. The save's files did not change.

## Next

1. Close the gaps listed in [LEAGUE_BEHAVIOUR.md](LEAGUE_BEHAVIOUR.md). Engine 0.4.0 is tuned to NHL 27 totals.
2. Use the save's young unsigned players as the first draft class, and bring lines, picks and injuries over.
3. Build the Windows installer with the franchise in it and try it on a PC without NHL 27.
4. jsim19 found that `python/events.py` reads periods one and two in the wrong order. Fix it in the companion.
5. jsim19's Advance day for NHL 27 saves stays separate. It writes to saves, and long careers still crash the game.
