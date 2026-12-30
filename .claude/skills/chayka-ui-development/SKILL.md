---
name: chayka-ui-development
description: Use when changing pages, tables, forms, navigation or styles of the game.
---

# Ui development

- All UI state is in `src/renderer/sim/ui/store.ts`. Change the career only through `act()`.
- `openPlayer` and `openGame` leave the page under them mounted. `back()` returns to it. `propose(id)` opens the trade desk. Do not set `player` or `game` by hand.
- Reuse `Table`, `Tabs`, `Pick`, `Rating`, `Points` and `Crest` from `ui/`, `MoneyInput` for money, `dealText` for contracts.
- Styles load in the order of `sim/entry.tsx`: `sim.css`, `layout.css`, and `night.css` last, which holds the look (colours, type, navigation, hero areas, motion). Change the look there. Tokens are at the top of `styles/blue-line-design.css`. Club colours are `--club-accent` and `--club-field`.
- Older style files have heavy selectors. When a rule in `night.css` does nothing, raise its weight with `#root` instead of adding `!important`.
- Show the reason when something is refused, and an empty state when there is nothing.
- **A page never scrolls. Boxes do.** Every page is `main.work.fx-page` with `Top` (title, tabs, note) and `Grid` and `Panel` from `ui/Layout.tsx`, which share the height of the window. A long list, a table or a message scrolls inside its own panel. Styles are in `layout.css`. The smoke test opens every page and fails when one is taller than the window.
- Sizes are in rem, and the size of a rem follows the window. Do not set heights in pixels.
- Give each tab one purpose and fill the space beside a short list with something the user needs there. Show an empty list as one line and put the next useful thing in its place.
- `Table` shows the player card beside it when there is room. Pass `wide` when a table has many columns, so it keeps the full width for longer.
- Check at 1024×768, 1280×720, 1440×900 and 1920×1080, with and without the art folder, with the keyboard, and look at the console.

## Cards, previews and questions

- `ui/Table.tsx` shows a card beside every list whose rows have `p`, `playerId`, `clubId` or `c`. Nothing has to be added on the page. Rows with a `role` (staff) have none.
- `ui/PlayerCard.tsx` has `Spotlight` (the card), `ClubSpotlight`, `PlayerList` (small cards), `Portrait`, `Radar` and `Skills`. `known()` gives what the user may know about a prospect. Never read `ratings` or `potential` of a prospect on a page.
- `franchise/preview.mts` has the numbers of cards and game previews.
- No popups. Use `Sure` for a button that has to ask first, and `askFirst` when there is no button to ask beside. A test looks for `confirm(`.
- A photo is missing for most players. Look at a page with the art folder and without it.

## The look

- One typeface, Archivo, in three widths: `--bl-wide` for names, scores and titles, `--bl-display` (narrow) for headings and numbers, `--bl-body` for the rest. `fonts.css` makes them.
- Red (`--lamp`) is for something urgent only. Gold (`--gold`) is for awards and champions only. The club's accent marks the main button, the open tab and the chosen row.
- One large thing on each page: the next game on Home, the player on a player page, the leader in the awards race, the champions after the final. Keep the rest quiet.
- Motion answers the user or shows a result. It stops with reduced motion.
- `franchise/alerts.mts` decides what is worth a toast after simulating, four at most. It compares the career before and after and saves nothing. Add a new kind there, with a test in `alerts.test.cjs`, not on a page.
- `awardRaces` in `season.mts` ranks every award. `awardsNow` takes the first of each race, so the page and the real winners agree.
- `roleAt` in `tradeRole.mts` is a rank by overall. Do not call it a trade value or a fit with tactics.
- `pages/Crown.tsx` shows the champions once after the final, also when the user's club was out.
