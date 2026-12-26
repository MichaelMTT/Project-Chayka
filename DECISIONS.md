# Decisions

Newest first. Add one when a choice would otherwise be questioned again.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-25 | Logos and photos are read from a folder of the user and are never in the package | They belong to the leagues, EA and photographers. An installer is passed on to others, a folder is not |
| 2026-12-25 | The NHL 27 save tools and the import from a save were removed | Project Chayka is a game of its own. They also needed Python, a vendored parser and half of the test suite. Roster files stay, because any source can write one |
| 2026-12-24 | Ratings calibration (BL-001) waits for 0.2 | Lineup ratings feed salaries, trades, growth and scoring. Moving them alone would break results already matched to real totals |
| 2026-12-24 | The value model adds up to club results instead of using shift regression | Shifts are not stored in a career. Credit shares can be explained and checked today |
| 2026-12-24 | A trade carries its roster moves and is judged on the league after it | Checking parts one by one caused BL-011 and BL-012 |
| 2026-12-24 | Extensions wait in `contract.next` | Replacing the running deal changed this season's cap |
| 2026-12-24 | An unknown clause list is stored as unknown | Guessing would allow or block trades for no reason |
| 2026-12-24 | The package is Electron plus one page, built by its own script | Leaving Python and the save tools out proves the game does not need them |
| 2026-12-24 | New data folder and database, no automatic copy from Blue Line | The original program and its data stay untouched |
| 2026-12-24 | Format ids (`blue-line-roster`, `bl-…`, `blue-line-live`) keep their names | Old files, careers and recordings must open |
| 2026-12-24 | Full git history was kept | Authorship and reasons stay visible |
| earlier | Engines are versioned and frozen | A recording only opens if the same engine gives the same digest |
