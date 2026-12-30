# Club draft priorities

Local base 594761b2dcc06aa5c9e88b10cb188403f808da8a includes #148 through b76a8a1 and dated pro scouting. The separate export fix remains independent.

Media use public prospect estimates with low confidence. For existing players they hold youth at the current level with the existing age and expiring-contract adjustments. The user's own staff can project growth. They predict other clubs from their reports, never those clubs' private grades. CPU clubs use public roster depth and private J26 prospect estimates. A mock is a forecast, not a promise of the actual pick.

The bottom quarter today and in three years are weighted 75/25 for contenders, 25/75 for rebuilders and evenly otherwise. Multiply by 0.25 at low confidence, 1 at moderate or 1.5 at high. That bounds how far need can displace a better grade. The acquiring club gets one tie-break per position. Its current class is excluded from established depth. Manual choice takes precedence, followed by the user's explicit list for delegated picks, then the Club ranking. Legacy classes retain their prior actual draft rules. No save schema, RNG or player rating changes.

## Checks

- Seed 156 previously swapped picks three and four in the media mock when only user scouting quality changed. The independent public projection passes that regression.
- Seed 149 generated three candidates within 0.06 CPU grade after the existing goalie discount. With the same pool, a shortage at C, D or G picked p434, p422 or p410 respectively. The receiving club held a traded pick. The staff mock agreed on those controlled observations. In a different close pair the contender took p401 and the rebuilder p412. A clearly better prospect wins even against a positional need.
- 60 focused checks passed across draftNeeds, shortlistDraft, scoutViews, draftRoom, mocks, draftPage, draftClassView, openingPicks and proScouting. TypeScript and Vite build passed. Existing dated mock, legacy digest, reload and no-random-draw checks passed.
- Windows Electron tests/electron/draftNeeds.cjs used 55 generated scouting days and a disposable career. Draft → Boards showed distinct Club and All ranks at seed 151. Six sizes from 1024×768 through 5120×1440 passed with software rendering after one GPU capture failed. No supplied roster, art or long-term balance gate in this scoped preview.
