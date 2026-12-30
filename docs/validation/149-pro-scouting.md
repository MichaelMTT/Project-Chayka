# Pro scouting review for #149

This slice builds on the second #148 direction preview at b76a8a1daf4ad6cd8970cdaff178336cedb67118. The independent export fix is eb74b6c474845e202bf803cc7a281ee09359357a. Integrate each once.

## How to try it

Open Trades and select Pro scouting. Choose Penalty kill, Right and Under $4M. The player must have at least ten NHL regular-season games and one minute per game on the penalty kill. Shot, control including signed extensions, time per game, cap hit and name are public filters. The listed PK units give context. Similar players match position, shot and any observed PK role within the active filters. The separate #202 system-fit helper does not enter the deal price.

Ask for a report. The club scouting desk reviews the visible overall and rounded midpoint of its existing card projection. A J26 view under a club-specific key stores the observation and effective scouting quality, including specialties once. Coverage is 100 times appearances divided by appearances plus ten. This is a gameplay convention, not a calibrated probability. The stored sample and J26 uncertainty determine the displayed band. Low confidence, fewer than ten games or a report aged 90 days withhold a cost. Refresh needs 45 days and new appearances. Historical views do not track live player changes. The current contract and team plan can still affect advice.

The cost band starts from the observed overall. Credit 40 percent of projected improvement for two or more signed years, 15 percent otherwise. Compare both ends with 79 for a regular and 85 for a premium asset. This heuristic describes a possible return, never the other GM's reservation price. A rebuilder gets a warning on short control. No action submits an offer. Add to trade uses the existing proposal flow and blocks replacing another club's pending proposal.

## Boundaries and checks

- Existing schema 15 view tuples only. No new field, upgrade step or RNG draw. Reports clear with the draft-class views at camp. A legacy knowledge-only draft must finish before the first pro review. Pro reports cannot unlock staff mocks. A damaged future observation fails the existing reader.
- Seed 149, eight clubs and 28 scheduled games. Changing only p144's hidden potential from 78 to 79 leaves both public projections at 78–79 and the same nonempty advisory band. Internal club values still differ. NOR offers p21 and its third for CED p82. The contender accepts, the rebuilder declines. Reviewing p82 leaves both full judgments unchanged. No price, acceptance, agent, lineup, development or simulation code is changed.
- Six report tests plus 45 existing checks passed together. Run Node tests for proScouting, m38, mocks, scoutViews, projections and draftRoom. TypeScript, Vite production build and changed-file Prettier passed.
- After building, run Electron with tests/electron/proScouting.cjs. The hidden Windows app used a temporary generated league with synthetic usage and no supplied artwork. The filters produced 28 matches. Enter requested a report. The review survived reopening and Add to trade opened the player. No renderer errors or panel overflow at 1024×768, 1280×720, 1440×900, 1920×1080, 2560×1080 or 5120×1440.

CPU prices and selection logic still use internal potential. Changing their information model needs a separate paired balance audit. The public media mock and draft need discrepancies remain for #150. This local preview has not been combined with #202, tested with supplied art or passed the final integration suite.
