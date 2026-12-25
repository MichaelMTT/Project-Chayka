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
