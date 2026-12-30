# Pro scouting portraits for #149

## User path

Open Trades → Pro scouting. Select a player to read the report beside the list. The name in the report opens the player profile. Add to trade opens a proposal. The list shows the rating at review and the saved projection range. Dates, confidence and estimated cost come from the same pro report as the detail panel. Unreviewed players show no projection. Stale and low-confidence reports withhold the price.

The first column uses the free agent badge for generated players. The current artwork source has priority through Face and its exact identity lookup. For missing or ambiguous identities, a labelled Avatar is a synthetic placeholder in this view only. A crest remains available if the portrait worker cannot draw. The page mounts at most 12 rows plus the selected report, using the existing visibility and bitmap cache. Resizing can leave a blank accelerated canvas in Electron. When the badge changes size the view repaints the thumbnail from cache.

## Checks

- TypeScript, Vite and 26 focused tests in proScouting, projections, portrait and art passed. No career schema, engine, scout calculation, rating or shared portrait code changed.
- After a game build, run Electron with `tests/electron/proScouting.cjs` for the generated case. Pass `--art=<authorized folder>` for the supplied roster. Each run uses a disposable profile. Both set fixture ice time, games, scout quality and report dates to exercise the same filters. The generated case also marks one simulated player as missing a verified photo.
- Both passed at 1024×768, 1280×720, 1440×900, 1920×1080, 2560×1080 and 5120×1440 plus a 125% zoom check at 1440. Pixel checks cover the first four pictures at 1024 and 1440. The supplied case checked the image paths for all 12 rows against exact identity lookups.
- The native checks cover role, handedness and cap filters, Enter to request a report, the saved range, changing selection, sorting, revisiting the tab, reopening the career, showing reviewed players and adding the target to a trade. No renderer errors. These checks do not submit a trade or exercise a packaged release.
