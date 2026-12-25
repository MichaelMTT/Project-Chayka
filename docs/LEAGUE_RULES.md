# League rules

What the code enforces today. Defaults come from `defaultConfig` in `franchise/create.mts` and can be set for a new career.

| Rule | Default |
| --- | --- |
| Clubs | 32 in four divisions (8, 16 and 24 also work) |
| Season | 82 games, 16 playoff clubs, best of seven |
| Roster | 23, and at least two goalies who can play |
| Cap, floor, minimum | $104M, $76.9M, $850K, rising 4% a year |
| One player's most | 20% of the cap |
| Contract length | 1 to 8 years, offer sheets 1 to 7 |
| Draft | 7 rounds, with a lottery |
| Free agents | Unrestricted at 27 or older when the deal ends |
| Kept salary | Half at most. Limits on number and total in `retainLimit` |

Results are worth two points, and one for a loss after 60 minutes. Regular-season overtime is three on three, then a shootout. Playoff overtime is five on five.

**The year:** opening night in October, trade deadline, playoffs, draft and player reviews in June, free agency from July 1, arbitration and offer sheets in summer, camp on September 20. Dates are in `seasonDates` in `franchise/season.mts`.

**Built:** waivers, buyouts, injured reserve relief, qualifying offers, arbitration, offer sheets with picks as payment, conditional picks, suspensions.

**Not built:** bonuses, contract limits for the user, three-way trades, emergency recalls, an expansion draft, the salary floor for the user.
