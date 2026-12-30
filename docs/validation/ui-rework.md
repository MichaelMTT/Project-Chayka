# UI rework

Branch `michael/ui-rework`, December 30, 2026. Not merged.

## What changed

- Look: `night.css` and `fonts.css` over the older styles, new tokens in `styles/blue-line-design.css`. Archivo replaces Manrope and Barlow in the game.
- Shell: grouped navigation with icons, a bar with the record, the date, search with faces, a bell and one large button for the next step.
- Home: the next game with the best player of each club, awards race beside the standings, the inbox and the club.
- League, Awards: every race with its leader and the ten closest players. `awardsNow` takes its winners from the same lists.
- Alerts: up to four after simulating, urgent ones first.
- Champions page after the final, also when the user's club was out. The bracket shows the champion.
- Trade desk: proposal in the middle, a menu of logos, filters for age, contract and order, the lineup rank at the other club, and the reason beside a trade that cannot be made. Conditional picks have their own tab.
- Game: the home logo at centre ice with the short name when there is no logo, a larger goal card, and the box score at the end.

## Checked

- Screenshots of every page at 1024×768, 1280×720 without art, 1440×900 and 1920×1080, from a January save. Playoffs, the last day of the playoffs and the day after at 1440×900 and 1024×768. No console errors.
- Tab order, visible focus, and Ctrl K on Home and Roster.
- New tests in `tests/js/alerts.test.cjs`. The other test files are unchanged.

## Second part: pages, card and events

- 787 JavaScript tests, typecheck, formatting and Electron smoke passed. New: `tests/js/moments.test.cjs`. The career fingerprint in `mentors.test.cjs` is the same once two renamed pages in the news text are put back.
- All 72 page and tab views at 1024×768 without art, 1280×720, 1440×900 and 1920×1080 from a January save: no console errors, and no page taller than the window. At 1024×768 six wide tables still scroll sideways.
- Played through: the lottery with the user's club in and out of it, the draft up to a pick and to the end, a free agent signed, an extension signed, an offer over the cap refused, all seven awards.
- Not tried: a screen reader, reduced motion on the new pages, a rejected offer that ends negotiations, the packaged app.
- With another club's offer on the table at 1024×768, years and clause need a scroll in the offer panel.
- Details and Morale on a player page, and the inbox and club panels on Home, scrolled in smaller windows. The third part changed that.

## Third part: Social, ticker and rumors

- New tests: `social.test.cjs` and `rumors.test.cjs`.
- Rumors in four careers of 32 clubs, one season each with `quickEngine`: 1, 2, 4 and 3.
- Home, Social and the player page at 1024×768, 1280×720, 1440×900 and 1920×1080 with art, in January, on July 1 and in a later season's camp. No console errors.
- The ticker stands still with reduced motion and when it is switched off. Tab reaches its scores and every post on the page, and nothing hidden.
- Not tried: a screen reader and the packaged app.

## Fourth part: filters

- New test: `filters.test.cjs`. It compares each count with the list that the choice gives.
- `extensionOrder.cjs` and `sortedBack.cjs` pass in Electron. The first one had to learn the page for a big signing, and the second one to find the position menu by its name. The smoke test now opens the goalies with their tab.
- Tried on a January career: three filters and a search, an empty list and its way out, removing one filter, clearing all, coming back from a player, leaving the page, page 2 going back to page 1, and where the keyboard focus goes.
- 18 lists at 1024×768, 1280×720 without art, 1440×900 and 1920×1080. The draft room at 1280×720. No console errors.
- On July 1, 399 free agents became 5 with three filters, and a restart kept them but not the typed search.
- Not tried: a screen reader and the packaged app.

## Fifth part: cards in the viewer, scores and wide screens

- New test: `cards.test.cjs`. It covers the playhead, the third goal, penalties called together, the free end of the ice, the limit for a big save, manpower for both clubs, and the goalie changes of real engine games.
- In 40 games a save on a chance of 0.15 or better came 2.5 times a game, and one of 0.25 or better 0.07 times. The limit is 0.15.
- The viewer at 1024×768, 1280×720 without art and with reduced motion, 1440×900, 1920×1080 and 5120×1440. The pages at 1920×1080, 2560×1080, 3440×1440 and 5120×1440. No console errors.
- Injury, new goalie and shootout cards, and the hat trick, were shown by putting such an event into a recording. The others came from the game itself.
- The viewer also ran with engine 0.20.0 (#218, commit 637c962, not merged) in a separate copy. Cards, penalties and the final screen worked.
- Scores were clicked on Home, in the calendar month and its list. A goal in a report opened its moment. Not clicked: the scores in a series, in Preview and at the world juniors.
- `series.cjs` had failed since the champions page came before the recap. It now clicks through that page and passes. Seven other Electron tests that touch these pages pass: `calendarFocus`, `extraTime`, `sortedBack`, `liveLines`, `missingRecording`, `viewerRestart` and the smoke test.
- Affiliate games have no report, so their scores open nothing.
- Not tried: a real ultrawide monitor (the sizes were emulated), a screen reader and the packaged app.

## Not done

- Line presets and locks (#203) and line familiarity (#204) need rules in `franchise/` first.
- Trades show a rank by overall. They do not say how a player fits a role or a system.
- Not tried with a screen reader, on a real tester's computer, or in the packaged app.
- The Statistics charts and the text on Staff and Owner keep their earlier layout.
