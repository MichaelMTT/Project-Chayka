# Hockey World validation for #271

## Windows package

The private Windows build uses Electron 45.8.2. The regular executable ran with `--smoke` in a disposable profile. The depth test ran the same executable, preload, main window and renderer from a temporary copy with a test driver in place of the standard smoke sequence. It used the game's built-in SHL clubs and fictional depth. No external rosters, tester careers or artwork were required.

Run `node tests/electron/worldDepth.cjs trials/private-tester/runtime/Project-Chayka-1.0.4-win-x64` after building with `node packaging/package_native.mjs --private-test`. The test prints the screenshot directory. It advances separate careers with seed 271 through three monthly steps using the preview engine. Both reached January 5, 2027.

| Check | Full | Results only |
| --- | --- | --- |
| Games played | 98 of 182 | 98 of 182 |
| Standings compared to the season model | 14 of 14 teams | 14 of 14 teams |
| Latest scores and opponents checked | 12 of 12 | 12 of 12 |
| Players in the season model | 280 | 0 |
| Player stats | Available | Unavailable message |
| Directory scroll and focus after Back | 64 px and SHL | 64 px and SHL |

All 182 schedule records matched between depths. The January 4 final shows Frölunda HC 0, Örebro HK 2. No individual box score was available. The watchlist opened the selected player, team and league. Back returned focus to each original link. A filtered pro scouting search retained the search, selected report and team link on return.

- Full [overview](full-overview.png), [result](full-result.png), [leaders](full-leaders.png) and [players](full-players.png)
- Results only [overview](results-overview.png), [result](results-result.png) and [leaders](results-leaders.png)
- [Watchlist links](scouting-links.png), [prospect list after Back](scouting-back.png) and [standings after Back](standings-back.png)

## Standings focus

In a repeated native smoke navigation sequence, iteration 13 restored the correct order and scroll position but focused the Schedule date button. An earlier Back animation frame ran after the next navigation. The regression test holds that frame until the standings team is restored. It failed on the first attempt before the guard and passed afterward. The guard ignores callbacks whose history stack has been superseded. Saved table state remains available through the destination's layout effects.

The repeated navigation trace passed 15 of 15 cycles after the fix. The depth harness checked eight sorted standings round trips in each SHL depth and eight in the career league, including the delayed callback. The standard smoke timeout remains five seconds. Both unmodified executable runs passed all 13 smoke steps. The team and schedule step took 1,498 ms and 1,488 ms.

## Native renderer

Run `tests/electron/worldHub.cjs` with Electron and set `WORLD_APP` to the private package's `resources/app` directory. For the second run set `WORLD_CAREER` to a JSON test career created by v1.0.1 with seed 26, eight clubs, 28 games and four playoff clubs. The harness uses temporary storage. Both careers passed all 84 tab checks combined (six tabs at seven viewport and zoom settings per career). It checks both NCAA lists (1,716 D1 and 2,867 D3), profile selection, favorites, search with Enter, Escape in the game dialog, nested player-to-club and player-to-league visits, and prospect league navigation.

- [Directory](directory.png), [D1](local-d1.png), [D3](local-d3.png) and [v1.0.1 career](legacy-1024.png)
- [1024×768](competition-1024.png), [1024×768 at 125%](competition-125.png) and [game details at 125%](fixture-125.png)
- [1280×720](competition-1280.png), [1440×900](competition-1440.png), [1920×1080](competition-1920.png), [2560×1080](competition-2560.png) and [5120×1440](competition-5120.png)

## Automated checks

Node 24.22.3 passed all 1,316 JavaScript tests with concurrency 3 in 450.899 seconds. No failures, cancellations or skips. The full-season save round trip took 13.522 seconds. The focused world, college, scouting, affiliation and documentation set passed 33 of 33. TypeScript, Prettier and skill synchronization passed.
