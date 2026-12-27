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
- Check at 1440 and 1024 wide, with the keyboard, and look at the console.

## Cards, previews and questions

- `ui/Table.tsx` shows a card beside every list whose rows have `p`, `playerId`, `clubId` or `c`. Nothing has to be added on the page. Rows with a `role` (staff) have none.
- `ui/PlayerCard.tsx` has `Spotlight` (the card), `ClubSpotlight`, `PlayerList` (small cards), `Portrait`, `Radar` and `Skills`. `known()` gives what the user may know about a prospect. Never read `ratings` or `potential` of a prospect on a page.
- `franchise/preview.mts` has the numbers of cards and game previews.
- No popups. Use `Sure` for a button that has to ask first, and `askFirst` when there is no button to ask beside. A test looks for `confirm(`.
- A photo is missing for most players. Look at a page with the art folder and without it.
