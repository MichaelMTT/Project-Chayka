# Decisions

Newest first. Add one when a choice would otherwise be questioned again.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-30 | The game keeps to the middle of a screen wider than 5:2, 2.4 times as wide as it is high | At 32:9 a name and its numbers were a metre apart. 21:9 and narrower use the whole width |
| 2026-12-30 | A card in the viewer is worked out from the events up to the playhead, and nothing about it is saved | It can never tell what the user has not seen, and it works for old recordings and every engine |
| 2026-12-30 | One filter bar for every long list. Filters all apply, show what they leave and are kept between sessions | Players of similar games complain most about building the same search again and about filters they cannot see |
| 2026-12-30 | A rumor is always true when told, rare, and saved | A made-up rumor teaches the user to ignore them, and a common one is a second trade block |
| 2026-12-30 | Social accounts parody known insiders and hockey accounts by name and format, without photos, real handles or real quotes | The user asked for names people recognize. The jokes are about how an account posts, not about the person |
| 2026-12-30 | Posts and the ticker are read from the career each time and not saved | Nothing can disagree with the career, and saves do not grow |
| 2026-12-30 | Pages are grouped by the job the user comes to do, listed once in `ui/pages.mts` | Lines were under Roster, unsigned picks under Scouting and leaders under League, so finding them meant knowing the program |
| 2026-12-30 | Event pages only show results the career already has | A lottery or an award that was drawn again on the page could differ from the save |
| 2026-12-30 | Only signings of top players and first-round picks get a full page | A page for every signing would soon be skipped, and the big ones with it |
| 2026-12-30 | The look is one last stylesheet, `night.css`, over the older ones (`event.css` came later for the event pages) | Rewriting every older rule at once would have hidden which change broke a page |
| 2026-12-30 | Trades show a rank by overall at the other club, not a fit | No rule says yet how a player fits a system, and a guess would read as a trade value |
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
