# Generated player sweaters

Based on acd536e after the #200 credit labels. The separate live assist count patch is independent.

A contracted player uses the NHL roster or the AHL affiliate identity. The affiliate view reverses roster statuses, so the resolver checks the underlying career. A temporary AHL player can use the team on the active affiliate sheet. Rights alone do not identify a playing team. Alpine placements currently store a name without a kit palette, so they retain a suit. The existing shoulder model uses the playing colours. Crests use the existing profile art lookup. No new marks or assets are added.

The face seed, age logic, GM editor choices and photo priority stay intact. Staff who played previously use the same identity in a suit. The canvas remounts on a changed portrait cache key. The game sheet supplies the colours for highlights, on-ice cards and the game summary.

## Checks

- Run the portrait, eventPortraits, eventCardView, cards, shownTexts and docs tests in tests/js. Type-check and format-check the touched files.
- Hidden Electron with disposable validated snapshots of seed 222, player p379. Search for Ville Makela. Compare pool, Anaheim, San Diego, Buffalo and return to Anaheim in 1440 × 900 and compact 1024 × 768 views. The test uses the same face ID, birth date and name in separate roster fixtures. Contract, number and ratings can differ between snapshots. Four distinct portrait images, identical canvas on return. The San Diego profile link opened AHL Teams. No renderer errors or window overflow.
- Changed Lakehaven’s current colours in a disposable save while keeping the 0.25.0 game sheet intact. The replay of the overtime goal at 1024 × 768 and 125% retained the original purple on the scorer, both helpers and the on-ice players. The supplied Lindholm image remained the same in the on-ice and player card views, with jersey fallback after a simulated image failure.
- The pictures are roster-state checks, not a simulation of a transaction chain. No season simulation or external asset changes.
