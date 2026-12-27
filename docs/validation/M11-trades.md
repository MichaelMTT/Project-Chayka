# M11 trades and movement

## Opening rosters

The [2024–25 NHL opening rosters](https://www.nhl.com/news/nhl-announces-opening-night-rosters-for-2024-25-season) listed 712 active players. The [2025–26 rosters](https://www.nhl.com/news/2025-2026-nhl-opening-day-rosters-announced) listed 726. Excluding injured and non-roster lists, 146 of 573 players identified on both changed clubs. Club identity follows the franchise, including Utah. Names ignore punctuation, case and accents. The comparison reconciles Andrey and Andrei Vasilevskiy, Mike and Michael Matheson and Matt and Matthew Boldy. It omits ambiguous duplicate names.

Of 97 returning players rated 88 or more in the supplied ratings, seven changed clubs (7.2%). These are present-day ratings applied retrospectively. One pair of opening nights cannot establish a long-term rate.

## Game

Run `node scripts/leaguelab.mjs 4 6 --games=84 --limit=1200` on seeds 1–4 with the same measurement code. The score-only engine skips affiliate games. Count a player rated 88+ on a computer club at the start of the season if he is still on a main roster after the offseason. Compare his club at the two snapshots. Trades are counted from the move log. The simulated snapshots can fall in camp, while the NHL lists are opening rosters.

| Metric | Main a340810 | M11 |
| --- | ---: | ---: |
| Returning stars changing clubs | 448 of 2,736 (16.4%) | 148 of 2,749 (5.4%) |
| Trades per season | 63.6 | 125.6 |
| Average share of cap spent | 88.9% | 89.0% |
| Highest free agent rating, average | 78.7 | 78.5 |
| Standard deviation of standings points | 9.76 | 9.79 |
| Different champions per six seasons | 5 | 5.25 |

Across the four seeds the six annual trade averages were 141.5, 124.5, 122, 119, 127.25 and 119.25. The annual star movement rates ranged from 3.7% to 7.7%. These are averages, not bounds on individual careers.

## Trade checks

The seed 11 example in `tests/js/m11.test.cjs` turns a second-round pick into a first through a rental under the old pricing rules. The new check prices both sides from the same perspective before allowing club preferences. A trade request no longer gives an immediate resale advantage. The tests also cover protected stars, duplicate assets, used picks and stale offers. They do not exhaust every possible trade sequence.
