# League rules

New careers use the 2026–27 rules below. The defaults are in `franchise/create.mts`. Schema 6 keeps the previous rules for careers made before M26, including their chosen schedule, conference seeding, lottery, waiver rules, contract terms and payroll checks. The historical starts still specify their own games and playoff places.

| Rule | Chayka | NHL | Comparison |
| --- | --- | --- | --- |
| Clubs | 32 in 2 conferences and 4 divisions. 8, 16 and 24 also work | 32 | same |
| Regular season | Default 84 games, 42 at home. Choose 10 to 84 | [84, Article 16](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=122) | same |
| Playoffs | Top three per division and two wild cards per conference. The higher division winner plays the lower wild card. Winners stay in their bracket | [NHL format](https://www.nhl.com/info/standings-info/playoff-format) | same for modern 16-place playoffs. Smaller fields use conferences because there are fewer places |
| Series | Best of seven | [Best of seven](https://www.nhl.com/info/standings-info/playoff-format) | same |
| Points | 2 for a win, 1 for a loss after 60 minutes | The same | same |
| Overtime | 3 on 3, then a shootout. 5 on 5 in the playoffs | The same | same |
| Roster | 23, and 18 skaters and 2 goalies dress | 23 | same |
| Cap and floor | $104M and $76.9M | [NHL and NHLPA payroll range](https://www.nhl.com/news/nhl-nhlpa-announce-team-payroll-range-for-2026-27-season) | same |
| Cap next year | Varies around 4% growth. Forecast on January 15 | Follows revenue | differs because the game does not model league revenue |
| Floor for the user | Below the floor, regular season play stops until a recall, signing or trade covers the gap. Long injury relief does not reduce floor spending | [Payroll range](https://www.nhl.com/news/nhl-nhlpa-announce-team-payroll-range-for-2026-27-season) | same minimum, measured on current payroll because the game does not accrue daily cap charges |
| Highest salary | 20% of the cap | 20% of the cap | same |
| Contract length | Seven years with the current club, six elsewhere including offer sheets | [NHL contract terms](https://www.nhl.com/sabres/news/nhl-new-collective-bargaining-agreement-details) | same maximums. Club rights stand in for eligibility because prior deadline rosters are unavailable |
| Contracts per club | 50 including affiliates. Reserve space for pending offer sheets and arbitration | [50 standard contracts](https://puckpedia.com/salary-cap/5-contract-limit) | same limit. Junior contracts count because the game has no contract slides |
| Unrestricted free agent | 27 or older at expiry | [27 or seven accrued seasons](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=43) | differs because accrued seasons require roster service that the game does not record |
| Waiver exemption | Age at first signing, elapsed seasons and games, including playoffs. Separate goalie thresholds. Eleven games shorten the exemption for teenage signings | [Article 13](https://media.nhl.com/site/asset/public/ext/2026-2030CBA.pdf#page=87), [age and game limits](https://puckpedia.com/salary-cap/waivers) | same thresholds. Starting rosters lack first signing dates, so entry years remaining and age estimate service. Professional seasons start at signing because other pro leagues are absent |
| Waivers for CPU clubs | Non-exempt roster cuts go on the wire until the next day. The user can claim them | [Regular waivers](https://puckpedia.com/salary-cap/waivers) | same for cuts to 23. Repeat clearances and emergency cap transfers differ because the game lacks cumulative roster days and emergency recalls |
| Retained salary | Half at most, 3 players per club, 2 clubs per player, 15% of the cap in total | [Also 75 regular season days between retentions](https://puckpedia.com/salary-cap/retained-salary) | differs because retained amounts have no transaction dates |
| Draft | 7 rounds on June 26 | 7 rounds | same round count |
| Draft lottery | Two weighted draws. Worst club has 185 of 1,000 combinations, distinct from its chance of picking first. Maximum rise of ten spots and two advances in five years | [NHL draw odds](https://www.nhl.com/news/topic/nhl-draft/2026-nhl-draft-lottery-set-for-may-5), [repeat winners](https://www.nhl.com/news/nhl-draft-lottery-changes-announced-for-2021-322838154) | same for 16 entrants. Custom fields scale the weights because the field size changes |
| Picks after the lottery | Reverse standings within groups. Division winners follow other early exits, then conference finalists, runner-up and champion | [NHL draft order](https://www.nhl.com/info/hockey-operations-guidelines) | same playoff groups. Later rounds reuse the lottery order because the draft stores one order for every round |

New standard careers carry four draft classes of picks. This is a simulation horizon. A [2026 Rangers trade](https://www.nhl.com/rangers/news/topic/press-releases/rangers-acquire-marcus-pettersson-in-exchange-for-2030-conditional-first-round-draft-pick) involved a conditional 2030 first. The fourth future class enters when free agency opens. The trade desk shows original ownership, transfers and outstanding claims within the career. Starting ownership differs because the supplied roster snapshot contains no historical pick ledger. Preset challenges and older careers retain their three-year issue schedule.

The game calendar uses October 7 for opening night, March 6 for the trade deadline, April 18 for the playoffs, June 26 for the draft, July 1 for free agency and September 20 for camp. See `seasonDates`.

The game includes waivers, buyouts, injured reserve relief, qualifying offers, arbitration, offer sheets with picks as payment, conditional and protected picks and suspensions. It omits signing and performance bonuses, three-way trades, emergency recalls, an emergency goalie, a cap for the playoff lineup and expansion drafts.
