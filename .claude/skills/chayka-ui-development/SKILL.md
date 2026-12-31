---
name: chayka-ui-development
description: Use when changing pages, tables, forms, navigation or styles of the game.
---

# Ui development

- All UI state is in `src/renderer/sim/ui/store.ts`. Change the career only through `act()`.
- `openPlayer` and `openGame` leave the page under them mounted. `back()` returns to it. `propose(id)` opens the trade desk. Do not set `player` or `game` by hand.
- Reuse `Table`, `Tabs`, `Pick`, `Rating`, `Points` and `Crest` from `ui/`, `MoneyInput` for money, `dealText` for contracts.
- Styles load in the order of `sim/entry.tsx`: `sim.css`, `layout.css`, then `night.css`, which holds the look (colours, type, navigation, hero areas, motion), `event.css` for the event pages and the preview card, and `game.css` last, for the viewer, scores and very wide screens. Change the look there. Tokens are at the top of `styles/blue-line-design.css`. Club colours are `--club-accent` and `--club-field`.
- Older style files have heavy selectors. When a rule in `night.css` does nothing, raise its weight with `#root` instead of adding `!important`.
- Show the reason when something is refused, and an empty state when there is nothing.
- **A page never scrolls. Boxes do.** Every page is `main.work.fx-page` with `Top` (title, tabs, note) and `Grid` and `Panel` from `ui/Layout.tsx`, which share the height of the window. A long list, a table or a message scrolls inside its own panel. Styles are in `layout.css`. The smoke test opens every page and fails when one is taller than the window.
- Sizes are in rem, and the size of a rem follows the window. Do not set heights in pixels.
- Give each tab one purpose and fill the space beside a short list with something the user needs there. Show an empty list as one line and put the next useful thing in its place.
- `Table` shows the player card beside it when there is room. Pass `wide` when a table has many columns, so it keeps the full width for longer.
- When a table overflows it tightens its columns, then drops the card (`data-full`), then hides the columns listed under `data-fewer` in `night.css`. Add a column there only when the player's own page shows it too.
- `Fit` hides what does not fit. Its box needs a fixed or `minmax(0,1fr)` height, or a half row stays in sight. `keep` names the part that must stay.
- What needs doing later than this week comes from `ahead()` in `franchise/briefing.mts`, never a second list on a page.
- A cell has `data-col` with the key of its column. When a row does not fit, leave out a column the card already shows (`@container stage`). The buttons at the end of a row stick, so words there cover the numbers: use an icon with a title and `sr-only` words.
- Check at 1024×768, 1280×720, 1440×900, 1920×1080, 2560×1080 and 5120×1440, with and without the art folder, with the keyboard, and look at the console.
- Boston and the short names hide problems. Look at Home and New career with the Maple Leafs, Blue Jackets and Mammoth too, and with a gold, a red and a dark club.

## Filters

- A list that people search has one filter bar: `useFilter(scope, rows, kit)` with `FilterBar`, or `FilterTable` for both together (`ui/Filters.tsx`). Do not build a row of `Pick`s for it. `Pick` is for what a page is about, such as the season, and goes in the bar as a child.
- The rules are in `franchise/filters.mts` (`byAge`, `byPrice`, `byRole`, `byWant`, `inBudget`…). A filter answers a question the page is for: can I afford them, would they play here, when do they leave. Do not add one because a column exists.
- Filters always all apply. Every choice shows how many it leaves, one that leaves nobody cannot be chosen, and one that cannot narrow the list is hidden.
- Pass `filter={f.mark}` to `Table`, so it goes back to the first page, and `NoneLeft` as its `empty`.
- Filters are kept between pages and between sessions, without the typed search. Use `usual` where a list has to start filtered.
- For prospects, filter by the scouts' report (`r.r`), never by `ratings` or `potential`.

## Pages and events

- `ui/pages.mts` is the only list of pages and tabs. Links in `franchise/` name a page and a tab ("Other leagues/World juniors" is a tab inside a tab), and tests compare them with it. Add a tab there first.
- A page is a job: Roster is who, Coaching is how they play, Contracts is what they cost, Free agents is who can join, Draft is the class and the draft room.
- `topicOf` in the same file says what the preview card answers on a page (contract, trade, coaching, growth, health, numbers). `answers()` in `PlayerCard.tsx` has the content. Pass `topic` only where the page cannot tell, such as in a message.
- `ui/Fit.tsx` shows as many whole parts as fit and hides the rest, so a card or summary never scrolls. The full list must be one click away.
- `celebrate(moment)` opens a page for something rare: a big signing, the user's own draft pick, the awards. `franchise/moments.mts` decides what is big and only reads the career. Do not add small events, or the big ones stop counting.
- `ui/Feature.tsx` is one player on a stage. Use it once on a page.
- Draft day always opens Home, because the lottery is there.

## The viewer, scores and wide screens

- `match/cards.mts` decides which card is on the ice and `match/EventCard.tsx` draws it. Give `cardAt` only events up to the playhead. Add a new kind of card there, with a test in `cards.test.cjs`.
- A card sits at the foot of the ice, at the end where nothing happened. The penalty clocks own the top right corner.
- Gold and the caps are for a hat trick only. Season totals show only while the game is new, because a recording is older than the statistics.
- The engine belongs to another owner. If a card needs a fact the event does not have, ask for it instead of changing the engine.
- A score is a button that opens its game: class `fx-score` and `openGame(id)`. Do not put it inside another button.
- Above 5:2 `#root` has a margin of `--edge` on both sides. Move anything with `position: fixed` by the same amount.

## Social and the ticker

- `franchise/social.mts` writes the posts and `franchise/ticker.mts` the line at the bottom. Both read the career, save nothing and never draw from `l.rng`. The same career gives the same posts.
- The regular accounts parody known insiders and hockey accounts: the format of the original, a name that is plainly a joke, a drawn sign from `ui/Avatar.tsx`. No photo, real handle or real quote. Joke about how an account posts or about a club, never about a person's life, an injury or a suspension.
- A number in a post comes from the career, also in ragebait. Memes are drawn from numbers, not from pictures found online.
- `turn(name, list)` rotates the texts. Give a new kind of post at least five, or a season repeats itself.
- A rumor comes from `franchise/rumors.mts`. Do not write one in `social.mts`: it has to be true, rare and saved.
- `Social.tsx` packs posts into pages by measured height, so nothing scrolls. The ticker is hidden during a game and an event page, stops under the pointer, on focus and with its button, and stands still with reduced motion.

## Cards, previews and questions

- `ui/Table.tsx` shows a card beside every list whose rows have `p`, `playerId`, `clubId` or `c`. Nothing has to be added on the page. Rows with a `role` (staff) have none.
- `ui/PlayerCard.tsx` has `Spotlight` (the card), `ClubSpotlight`, `PlayerList` (small cards), `Portrait`, `Radar` and `Skills`. `known()` gives what the user may know about a prospect. Never read `ratings` or `potential` of a prospect on a page.
- `franchise/preview.mts` has the numbers of cards and game previews.
- No popups. Use `Sure` for a button that has to ask first, and `askFirst` when there is no button to ask beside. A test looks for `confirm(`.
- A photo is missing for most players. Look at a page with the art folder and without it.

## The look

- One typeface, Archivo, in three widths: `--bl-wide` for names, scores and titles, `--bl-display` (narrow) for headings and numbers, `--bl-body` for the rest. `fonts.css` makes them.
- Red (`--lamp`) is for something urgent only. Gold (`--gold`) is for awards and champions only. The club's accent marks the main button, the open tab and the chosen row.
- Do not mix the club's accent into a navy surface: gold turns olive. What is chosen is steel (`--pick`) with the club at its edge.
- One large thing on each page: the next game on Home, the player on a player page, the leader in the awards race, the champions after the final. Keep the rest quiet.
- Motion answers the user or shows a result. It stops with reduced motion.
- `franchise/alerts.mts` decides what is worth a toast after simulating, four at most. It compares the career before and after and saves nothing. Add a new kind there, with a test in `alerts.test.cjs`, not on a page.
- `awardRaces` in `season.mts` ranks every award. `awardsNow` takes the first of each race, so the page and the real winners agree.
- `roleAt` in `tradeRole.mts` is a rank by overall. Do not call it a trade value or a fit with tactics.
- `pages/Crown.tsx` shows the champions once after the final, also when the user's club was out.
