---
name: chayka-ui-development
description: Use when changing pages, tables, forms, navigation or styles of the game.
---

# Ui development

- All UI state is in `src/renderer/sim/ui/store.ts`. Change the career only through `act()`.
- `openPlayer` and `openGame` leave the page under them mounted. `back()` returns to it. `propose(id)` opens the trade desk. Do not set `player` or `game` by hand.
- Reuse `Table`, `Tabs`, `Pick`, `Rating`, `Points` and `Crest` from `ui/`, `MoneyInput` for money, `dealText` for contracts.
- Styles are in `src/renderer/sim/sim.css`. Club colours are `--club-accent` and `--club-field`.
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
