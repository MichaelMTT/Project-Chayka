# Pick valuation evidence and proposed checks (#198)

This checkpoint leaves trade rules unchanged. Both prices and conditional offers use `market.mts`, also edited in #210. #209 edits roster strength and creation. Base 89d9c72 includes #208.

## Reproduce

Run `node scripts/pick198.mjs` from the repository root. Append `--verify` to require all four open checks to pass. That mode intentionally fails on the baseline. The script uses seed 198, 32 generated clubs, 84 games, synthetic regulation scores and a prescribed legal lottery outcome. It calls the game's pick price, draft turns and trade judge directly. No saved game or career RNG is consumed by pricing.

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

## Proposed model for review

1. Start with a first-round curve in neutral game units. Linearly interpolate the (slot, value) pairs (1, 45), (3, 31), (5, 24), (11, 16), (14, 12), (21, 9.5), (26, 7), (32, 6). These are tuning assumptions. Keep the existing later rounds for a first experiment. A known #11 versus #14 gap of 4 is close to a typical second (4.4). The #21 versus #26 gap of 2.5 is below the Montreal package, and the Chicago gap is also low. Record residuals before changing other rounds. Test franchise-player prices before accepting the top premium.
2. For the active draft only, use the published original-team order from `turns` when revealed. Respect any unrevealed lottery UI state. Ignore standings then. Preserve original ownership identity, current holder, spent picks, old career trading restrictions and M51 locks in `draftInventory`. No new saved fields.
3. Before the draw compute expected **value** across slots. For a reproducible initial trial, use observed regular-season points P and games g, total G, and league-standardized lineup strength z (zero for equal strengths). Set prior q = clamp(0.55 + 0.05z, 0.35, 0.75). Forecast final points as P + 2(G−g)(P/2 + 20q)/(g+20). The 20-game prior shrinks early points percentage. Give each club independent remaining-point noise with standard deviation sqrt(G−g). Use 256 fixed, paired positive/negative normal scenarios indexed by stable club ID, never the league RNG or future scores. Average ties symmetrically. Check convergence against 1,024 scenarios outside the trade loop.
4. For each projected non-playoff field enumerate both weighted draws without replacement using the same lock, advancement and recent-win rules as `postseason.lottery`. Extract a shared pure transition before integration. Use actual qualifiers when settled, league tiebreaks and postseason tiers where known. Keep custom leagues on their own `scouting.openDraft` rules. Cache only within one evaluation, and benchmark before wider use.
5. For d extra years blend the projected mean toward the league mean with weight 0.5^d on the projection, then multiply by 0.9^d. Apply club preferences once after neutral pricing. For protection, sum slot probabilities times slot values outside the protected range and substitute the discounted fallback for protected outcomes. Replace the current flat 0.85 adjustment for this branch only. Keep pending conditions, unresolved holds and offer sheets unavailable. Never count both picks as transferable.
6. After #210, first test the revealed-order change through both trade directions, including adding low picks to buy #1. Then verify uneven schedules, tied starts, near-elimination, lottery eligibility, protections and future horizons. Check #147 planner and #148 club preferences against the same neutral basis. Track accepted trades and cycle exploits under #164. Recheck generated and supplied careers in Electron. No game change or calibration is claimed here.
