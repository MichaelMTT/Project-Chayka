# Draft shortlist interaction (#177)

Base 4091512. Run `npm run build:game`, then
`node node_modules/electron/cli.js tests/electron/draftShortlist.cjs --ozone-platform=headless --disable-gpu`.
Linux Electron 45.8.2, 1024×768, temporary profile, no artwork (zero images).

Advance the seed 5 short bracket to June 26, 2027 and run the draft to
Ashford's first turn, pick 6. Give the first remaining prospect the
synthetic name Jaakko Maximilian van der Hämäläinen-Montgomery and put
only that player on the shortlist. Tab and Space through Continue and
Open Draft. Tab to Order, press Down for Your shortlist and Tab to the name.

Expected separate buttons for opening the player and making the pick.
Before the fix the name extended to x=1126 and Draft started at x=937.
The regression failed the bounds and center hit checks. A separate
elementFromPoint probe with the new style disabled identified Draft
as the target at the center of the name.

After wrapping, the name ended at x=928 and both center hits reached
the correct buttons. Space opened the player. Back restored name focus.
Tab and Space drafted the intended player. The clock showed pick 7 and
the correct last pick, the empty shortlist message appeared and the
Draft action was absent on the other club's turn. No renderer errors.
This pass covers one manual pick. Other sizes, artwork and Windows
remain unchecked for this interaction.
