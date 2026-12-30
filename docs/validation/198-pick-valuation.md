# Draft pick trade valuation (#198)

## Original reproduction on 89d9c72

Run `node scripts/pick198.mjs` from the repository root. Append `--verify` to require all checks to pass. That mode intentionally fails on the baseline. The script uses seed 198, 32 generated clubs, 84 games, synthetic regulation scores and a prescribed legal lottery outcome. It calls the game's pick price, draft turns and trade judge directly. No saved game or career RNG is consumed by pricing.

- Reversing the storage order of clubs with no results changes the identical first from 14.85 to 7.15.
- At 4, 42, 80 and 84 games played, the winless and undefeated clubs' firsts stay at 14.85 and 7.15. A year later both cost 9.90. Current rank alone determines the spread.
- With seed five drawing first and seed two drawing second, the worst club picks third. Seed five still costs 13.85645 after the draw. Third costs 14.85. Both a user and a CPU proposer can exchange #3 alone for #1 through `judge`. This isolates acceptance, not spontaneous offer frequency.
- Neutral value follows the original team after an ownership change. A protected first and its fallback both lock. Keep these invariants.

## NHL evidence

The [2026 NHL allocation](https://media.nhl.com/site/vasset/public/attachments/2026/04/19713/Draft%20Lottery%20April%2017.pdf) assigns 185 of 1,000 combinations to last place. With all 16 eligible, seeds 12–16 add 70 combinations where last place keeps first, giving 25.5% for first overall. The [NHL draw report](https://media.nhl.com/site/vasset/public/attachments/2026/05/19778/2026%20DraftLottery%20TOR%20SJS.pdf) describes two drawings and a maximum rise of ten places. Toronto rose from fifth to first. The [NHL format history](https://records.nhl.com/draft/draft-lottery?view=draft-lottery-formats&year=all) describes the five-year restriction on upward wins. Use the game's eligibility and weights for each league. Do not assume 2026 odds apply to every future field.

Three 2024 known-slot trades give checks on the price of moving up. These are package observations, with no direct estimate for #1.

| Acquirer and source | Received | Sent |
| --- | --- | --- |
| [San Jose](https://www.nhl.com/sharks/news/sharks-acquire-11th-overall-selection-from-buffalo-sabres) | 11 | 14, 42 |
| [Montreal](https://www.nhl.com/canadiens/news/canadiens-acquire-first-round-pick-from-los-angeles-kings) | 21 | 26, 57, 198 |
| [Chicago](https://www.nhl.com/blackhawks/news/release-blackhawks-acquire-draft-picks-from-new-york-islanders) | 18, 50 | 20, 54, 61 |

## Implemented model

Use `node scripts/pick198.mjs --verify` to check the price gaps and both trade directions on the integrated #210 base a501535. The results below compare neutral prices. Club preferences and package discounts remain separate.

| Games played | Bottom club | Contender | Bottom next year | Contender next year |
| ---: | ---: | ---: | ---: | ---: |
| 4 | 25.68 | 6.83 | 18.22 | 9.74 |
| 42 | 34.39 | 6.09 | 22.14 | 9.41 |
| 80 | 35.78 | 6.00 | 22.77 | 9.37 |
| 84 | 35.89 | 6.00 | 22.81 | 9.37 |

Reversing club storage gives 16.85 both ways. The fifth seed before the draw is worth 26.04. After the draw, first overall costs 45, third 31 and last 6. The answering club declines third alone for first in both user and CPU proposals.

1. Linearly interpolate the first-round (slot, value) pairs (1, 45), (3, 31), (5, 24), (11, 16), (14, 12), (21, 9.5), (26, 7), (32, 6). Normalize other league sizes to this span. Later rounds keep their original linear slot curve. These are tuning assumptions. The #11 versus #14 gap of 4 is close to the price of #42. The #21 versus #26 gap of 2.5 falls below the Montreal package. The Chicago gap is also low. Do not infer an observed #1 price from those trades.
2. When the game has drawn the active draft, use the original team's actual index in the saved order. The optional animation tracks viewing progress separately on each machine. Only the active draft uses this order. The owner, spent picks, older career trading restrictions and M51 locks still come from the existing ledger.
3. For regular-season points P, games played g, scheduled season length G and standardized lineup strength z, set prior q = clamp(0.55 + 0.05z, 0.35, 0.75). Forecast P + 2(G−g)(P/2 + 20q)/(g+20) final points. Use zero z when strengths are equal. The 20-game prior matters most early. Rank 16 fixed normal samples and their negatives per club with standard deviation sqrt(G−g). Samples use stable club IDs, never the career RNG or future results. Finished seasons use the standings tiebreak order. Actual playoff participants override the projected league cutoff once series exist.
4. Each projected field uses all possible pairs of lottery draws with the game's combinations, eligibility and locked slots. Custom leagues use their declining weights on each remaining field. Sum probabilities times slot values. Cache only the rule-specific draw matrix across evaluations. The forecast is local to one appraisal.
5. For d extra years mix the projected slot probabilities with a uniform distribution, retaining weight 0.5^d on the projection. Apply a 0.9^d discount to the resulting price. A future contender pick can therefore exceed today's known late first. Substitute the discounted fallback's value for protected outcomes only. Use the same neutral basis for both parties, then apply the existing club preferences.

## Limits

This is a bounded pricing change. The uncertainty model approximates qualification and does not simulate conference wild cards, future playoff rounds or injuries. Future drafts regress toward league-average slots instead of forecasting each future roster and eligibility window. Check convergence with more samples, accepted trade volume and package exploits across supplied and generated careers under #164. Revisit the curve against franchise-player trades and coordinate #147 and #148. No new save fields or engine changes.
