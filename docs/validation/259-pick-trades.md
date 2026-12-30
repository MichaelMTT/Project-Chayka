# Draft pick negotiations [#259](https://github.com/MichaelMTT/Project-Chayka/issues/259)

## Initial reproduction at 083dfe1 before the tier follow-up

Generated seed 198, 32 clubs, known draft order set to club order. Each row starts fresh. Club 16 offers existing picks to club 2. Slots follow the original club even after reassignment. All listed offers passed legality. The table shows internal credit / minimum return for the user proposal, rounded only here. Tests also exercise the answering GM with a third club as user.

| Offered | Wanted | Main 4048611 | Candidate | Decision |
| --- | --- | --- | --- | --- |
| 16, 65 | 2 | 15.62 / 44.58 | 12.75 / 57.07 | Both decline |
| 65–67 | 32 | 8.92 / 7.29 | 5.47 / 7.29 | Accept → decline |
| 65–74 | 16 | 16.54 / 13.45 | 3.84 / 13.45 | Accept → decline |
| 97–106 | 24 | 10.33 / 9.62 | 2.36 / 9.62 | Accept → decline |
| 129–144 | 32 | 7.53 / 7.29 | 1.55 / 7.29 | Accept → decline |
| 33–41 | 5 | 29.37 / 28.27 | 6.85 / 30.58 | Accept → decline |
| 3, 16, 33 | 2 | 49.58 / 44.58 | 49.58 / 47.71 | Both accept |
| 1 | 2 | 50.43 / 44.58 | 50.43 / 44.58 | Both accept |
| 26, 57, 198 | 21 | 11.58 / 11.37 | 11.58 / 11.37 | Both accept |
| 20, 54, 61 | 18, 50 | 16.97 / 16.68 | 16.97 / 16.68 | Both accept |
| 14, 42 | 11 | 18.08 / 18.95 | 18.08 / 18.95 | Both decline |

The reported 16 plus a third for 2 did not reproduce with known order. A separate opening-day seed 161 probe accepted the rights to picks that were later assigned synthetic slots 16, 80 and 2. The price at that point cannot know the draw. Without the original save, date, conditions and trade path we cannot identify the original cause. Keep [#198](198-pick-valuation.md) closed unless its regression fixture fails or further evidence surfaces.

## Evidence and limits

- [NHL lottery formats](https://records.nhl.com/draft/draft-lottery?view=draft-lottery-formats&year=all) describe two drawings, the ten-place rise limit and repeat-win restrictions. [Horvat](https://www.nhl.com/news/islanders-acquire-bo-horvat-in-trade-with-canucks-340604068) illustrates a top-12 first that could roll to next year.
- [NHL draft order review](https://www.nhl.com/news/topic/nhl-draft/by-the-numbers-breaking-down-2026-nhl-draft-order) identifies the long gap between draft-week moves of top-five selections. [Hartford’s move for Pronger](https://www.nhl.com/news/chris-pronger-100-greatest-nhl-hockey-players-285402356) involved 6, 45, 58 and Makarov plus a separate Florida arrangement. [Chicago’s trade for Byram](https://www.nhl.com/news/topic/trade-coverage/bowen-byram-traded-to-chicago-blackhawks-by-buffalo-sabres) included 4, 45 and Crevier for Byram and Greenway.
- See [the three 2024 trade sources](198-pick-valuation.md) for the last three rows. This seller accepts two of three. Different clubs, eras, player packages, protections and selection of completed deals preclude estimating league-wide acceptance rates from these examples.

## Initial decision rules

The response to a proposal uses the existing #198 neutral curve, forecast and protection fallback. Only the answering GM with NHL rules and club identity adds a price for surrendering early access. The initial premium tapered to zero by pick 11 in a 32-team league. The follow-up below replaces this cutoff. It considers own-pick exposure, other available firsts, direction, current public tier, the drop five picks later and positional need among nearby choices. A guaranteed upgrade preserves access. A short move down within the same public tier costs less. Before the draw, probability-weight the premium at reduced confidence. Later classes receive no current player grades.

Use [#150](https://github.com/MichaelMTT/Project-Chayka/issues/150) public depth and published prospect ranges. Exclude completed selections, private scouting, shortlist and future RNG. Keep [#148](https://github.com/MichaelMTT/Project-Chayka/issues/148) contract, cap, direction and roster costs, [#149](https://github.com/MichaelMTT/Project-Chayka/issues/149) report boundaries and [#202](https://github.com/MichaelMTT/Project-Chayka/issues/202) visible fit separate.

Apply the usual 0.82 per additional asset after sorting. Before that step, when the strongest return (player or pick) is below 70% of the largest first requested, each successive pick gets a further factor of the cubed fraction of that threshold. From the fourth pick onward compound another 0.4 per pick. These are tunable game design choices. No count veto, extra RNG draw, schema, compensation-sheet, roster or engine change.

The normal proposal and counter search share the assessment. CPU generation still uses its own opportunity and lineup screens. Preapproved acceptance and emergency cap relief retain their existing legality paths. A successful valuation test does not imply the CPU will generate that offer. No full-career trade-frequency study or native UI verification in this slice.

Run `node --test tests/js/pickRealism.test.cjs tests/js/pickProjection.test.cjs` and `node scripts/pick198.mjs --verify`. For longer calibration, record proposals and refusals by timing, forecast band, actual selection, plan, assets and rights before comparing completed trades. Do not use realized future slots in the negotiation.

## Follow-up on first-round context

The price of access now fades with the cube of the fraction of the round remaining. A known, unconditional first coming back can preserve access to comparable public prospects. A three-point public grade gap eliminates substitution credit. The adjustment peaks at 12% in the middle of the round and falls with positional need and distance. The CPU seller also requires full undiscounted neutral value when granting a discount. These are design bounds, independent of the identities or slots in historical trades.

The paired screen used generated seeds 4, 161 and 198, each with Contending, Building and Rebuilding sellers. Synthetic regulation scores favored the higher club index except every third game (zero-based index modulo three equals one). The worst seed retained first and seed 2, 8 or 12 won second. We checked the identical rights before games, using only results before the deadline, then with order fixed. The 16th seed bid its first and third for the eventual second. Each side accepted 6/27 at opening and 0/27 at the deadline and draft, unchanged from the initial branch.

For seed 2 winning second, the same two clubs traded reassigned assets in nine contexts. User and CPU answers matched. All 45 weak stacks remained rejected (65–67 for 32, 65–74 for 16, 97–106 for 24, 129–144 for 32 and 33–41 for 5). The 3, 16 and 33 package bought 2 in all nine. The 14 and 42 package bought 11 in six, up from zero. Picks 22 and 31 bought 13 in five but still missed 12 in all nine. A ten-place drop from 12 allows at most about 7.4% substitution credit even on an equally graded board, short of the roughly 10% needed after package discount and asking margin. Picks 20 and 31 bought 12 in three. The longer move remains conservative. These paired stress cases do not measure season-wide acceptance rates.
