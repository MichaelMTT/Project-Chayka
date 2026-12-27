# League rules

What the code enforces today, beside the NHL in 2026–27. Defaults come from `defaultConfig` in `franchise/create.mts`. **Session M26** closes the gaps marked "differs".

| Rule | Chayka | NHL | |
| --- | --- | --- | --- |
| Clubs | 32 in 2 conferences and 4 divisions. 8, 16 and 24 also work | 32 | same |
| Regular season | New careers default to 84 games. Choose 10 to 84. Existing careers keep their schedule length. | [84, Article 16](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=122) | same |
| Playoffs | The best 8 of each conference | [Top 3 of each division and 2 wild cards](https://nhl.com/info/standings-info/playoff-format) | differs |
| Series | Best of seven | Best of seven | same |
| Points | 2 for a win, 1 for a loss after 60 minutes | The same | same |
| Overtime | 3 on 3, then a shootout. 5 on 5 in the playoffs | The same | same |
| Roster | 23, and 18 skaters and 2 goalies dress | 23 | same |
| Cap and floor | $104M and $76.9M | [$104M and $76.9M](https://thescore.com/nhl/news/3205832) | same |
| Cap next year | Different every year, 4% on average. A forecast on January 15. Careers from before M23: 4% every year | Follows revenue. $113.5M projected for 2027–28 | differs, because revenue is not simulated |
| Floor for the user | Not enforced | Applies to every club | differs |
| Highest salary | 20% of the cap | 20% of the cap | same, NHL side not looked up again |
| Contract length | 1 to 8 years, offer sheets 1 to 7 | 7 with the own club, 6 elsewhere | differs |
| Contracts per club | CPU clubs stop at 50. No limit for the user | 50 | differs |
| Unrestricted free agent | 27 or older when the deal ends | 27, or seven seasons | differs |
| Waiver exemption | Entry-level contract, or under 23 with fewer than 160 games | [By age at signing](https://www.puckpedia.com/salary-cap/waivers), with other limits for goalies | differs |
| Waivers for CPU clubs | None when they cut to 23 | Every club | differs |
| Retained salary | Half at most, 3 players per club, 2 clubs per player, 15% of the cap in total | The same limits, and 75 days between two clubs retaining | differs |
| Draft | 7 rounds, June 26 | 7 rounds | same |
| Draft lottery | 2 draws. Any club out of the playoffs can win. The worst has about a 21% chance at the first pick with 16 clubs in it | [2 draws, 18.5% for the worst, nobody moves up more than 10 places](https://www.nhl.com/news/2025-nhl-draft-lottery-to-be-held-live-for-1st-time) | differs |
| Picks after the lottery | Reverse order of the standings | Playoff results count too | differs |

NHL cells without a link are general knowledge and were not looked up. Check them against the agreement before building M26.

**The year:** opening night October 7, trade deadline March 6, last game April 14, playoffs from April 18, draft June 26, free agency July 1, training camp September 20. The dates are in `seasonDates`.

**Built:** waivers, buyouts, injured reserve relief, qualifying offers, arbitration, offer sheets with picks as payment, conditional and protected picks, suspensions.

**Not built:** signing and performance bonuses, three-way trades, emergency recalls, an emergency goalie, a cap for the playoff lineup, an expansion draft.
