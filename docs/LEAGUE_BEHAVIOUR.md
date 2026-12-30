# How the league runs itself

Rules live in `sim/franchise/clubs.mts` (clubs run by the computer), `market.mts`, `season.mts` and `create.mts`. They are our own design. NHL 27 was only measured from outside, in one season of test saves.

## Player size

Player profiles, cards, prospect comparisons and the roster and affiliate tables show height and weight. Each measurement comes from the roster file when supplied, then the December 28, 2026 NHL snapshot matched by name and birth date. Missing measurements are generated from name, birth date and position. A generated measurement for a player who may be real is marked estimated. Size is for display and roster exports and has no effect on the simulation.

## Contracts
- Clubs settle expiring deals best player first, with room kept for the rest of the roster. Good and restricted players mostly stay. Rebuilding clubs let older ones go.
- Good players ask for 5 to 8 years, few deals run past age 37, and long deals cost a little more because the cap rises.
- Unsigned players lower their price every week from July 1. This applies to the user's offers too.
- Clubs under the salary floor pay 15% more, or take a contract another club wants gone and get a third-round pick with it.
- Clubs may buy out one badly overpaid veteran each summer. They keep at most 50 contracts.
- Just before free agency opens, clubs sign free agents up to 25 who can still become regulars, for two years with the affiliate. The club with the fewest contracts that can pay comes first, and none goes past 46 this way. They keep their own prospects in the affiliate up to 25 too.
- At camp the best players get the places. A player up to 25 who is still growing counts one point more, so a close call goes to him.

## Trades between other clubs
About 55 to 75 a year: most before the deadline, at the draft and in early July. Near the deadline, clubs low in the standings sell expiring contracts for picks and prospects. Trades of players rated 83 or more appear in News.

Since 0.2.2 a club judges a player by the goals he adds to its own lineup, see [PLAYER_VALUATION](PLAYER_VALUATION.md#how-clubs-use-it-022). It pays most for a starting goalie and a first line, and little for a fourth.

## Ratings and growth
Rules are in `growth.mts`.
- A new league copies the spread measured on NHL 27 rosters: first-line players and starters differ most, depth players least.
- Young players close the gap to their potential by 28, most of it by 23. Coaching, ice time, recent play, morale and each player's own timing change the speed.
- Decline starts between 28.6 and 33 (goalies 1.5 years later) at a speed that differs between players. Skating and strength go first, passing and faceoffs last.
- Forwards are skill, power, defensive or all-round, read from their own ratings each time, so nothing extra is saved. The type and the position (centre or wing) decide which skills grow most. The overall grows as fast for all. Power forwards need longer before 22 and decline a little sooner, defensive ones later. **These rules are our own design**, not measured in NHL 27.
- Defensemen are offensive, defensive or two-way, compared with the other defensemen in the league. Supplied and invented lineups place the skills of defensemen differently, so a fixed measure called every NHL defenseman offensive.
- Defensemen come along slower before 22 and are level with forwards by 28. In the supplied NHL lineups 9% of the best quarter of defensemen are under 25, against 20% of the forwards, and they are 0.8 ± 0.7 years older. That is weak evidence, so the step is small. Defensive defensemen decline latest.
- A skater's focus gives one skill 2.2 times its share and leaves the overall alone. Other clubs choose one for skaters under 28 at camp, three times in four for the weak side. When they mostly trained strengths, the gap between offensive and defensive skills grew to 10 points for defensemen, against 3 to 4 in the NHL lineups. Now it is about 6 after ten years.
- A skater's ice time counts up to 25. For a forward 20 minutes a night give 25% more growth than 10. A defenseman needs 4.5 minutes more for the same. After five AHL appearances, affiliate development reflects average minutes for skaters and the share of games played for goalies.
- Goalies have one skill, so they differ in when they arrive and how steady they are. Three in ten are late: well behind at 23 and still improving until 31. Three in ten are streaky: a season can lie up to 3 points of quality above or below the usual level, and the ceiling moves along. The rest are steady. The kind is fixed for each goalie, not saved, and shown on the Development tab from 23 on. On average no kind ends higher. **This is our own design.** The NHL lineups only show that goalies are the oldest group: 10% are under 25, and none is under 21.
- A young goalie learns by playing. A backup with every seventh game learns less than with the affiliate.
- The yearly review takes 0.68 off a goalie's ceiling on average, against 0.6 for skaters. Until J25 it was 0.5 and 0.55. Measured over 21 seasons in four leagues (seeds 101 to 104, 24 games a season, stand-in), averages of the last ten years before and after J25: all players 82.6 and 82.7, first line 88.7 and 88.9, fourth line 79.4 and 79.5, first pair 87.2 and 87.3, third pair 79.6 and 79.3, starters 87.7 and 87.7, backups 82.7 and 82.8, players rated 90 or more 69 and 74, roster places from rounds 3 to 7 27.4% and 26.8%. The goalie number was 0.6 until J14, which stopped older goalies from breaking out without a limit. Measured over 30 seasons in six leagues (seeds 101 to 106, 24 games a season, stand-in), starters average 86.9 and backups 82.1, against 87.2 and 82.4 before J14. With J14 and 0.6 they were 86.7 and 81.8.
- Star numbers level off after about ten seasons, at a higher level than before J25. Measured over 20 seasons in six leagues (seeds 4 and 101 to 105, 24 games a season, stand-in), 5374a07 against 7cd70dd, which has J25, J26, J27 and M44. Players rated 90 or more in seasons 1, 5, 10, 15 and 20: 50, 60, 68, 67 and 67 before, 50, 69, 81, 81 and 76 after. Average of the last eight seasons: 66 and 78, a difference of 12 (95% interval 5 to 18), higher in five of the six leagues. All players 82.7 and 82.9. The slope over seasons 6 to 20 is -0.25 a season (-1.7 to 1.2), so a slow rise of about one a season cannot be ruled out. Which change adds the stars was not tested. Left as it is on purpose. Not measured with the live engine, 82 games or a managed club.
- Goalies have no focus. Until J4, "Goaltending" doubled the growth of the user's own goalies for nothing.
- At camp a few players break out or fall back. A good season and quick learning make a breakout more likely. Each year about one in eleven low-potential players aged 19 to 24 turns out to be a late bloomer, up to twice as many among quick learners and hardly any among slow ones.
- A potential has two numbers: the level a player will probably reach, which growth heads for, and a ceiling. At 24 the ceiling lies 0.6 to 2.8 points of quality above that level, and half a point more for each year before. At 25 and 26, and at 27 and 28 for half of the players, a breakout at camp moves the likely level toward the ceiling (10% a year, then 14%), never past it. From 29 there is no room left, for late goalies from 32. About one in five ends at the ceiling of 24. **This is our own design.** The save only holds a ceiling between such a breakout and 29. Contracts, trades and the draft go by the likely level.
- Until 24 every camp also moves the likely level, and the ceiling with it, by up to 1.5 points of quality for how quickly a player learned that season, up to 0.8 for recent play, +0.4 for regular games in the league, -0.3 to +0.4 for ice time there, -0.8 for hardly playing, up to -0.6 for time lost to injury, the club's coaches, and luck. Half of a season's learning is a tendency that is fixed for each player, and the rest is new every year (J25). Both are invented and not saved. Before J25 learning was the same every year, and it alone explained much of where a player ended. Within 12 points of the highest ceiling it helps less and less. The Development tab shows where a ceiling is likely to go, and the news at camp gives the reason.
- Games missed through injury are not held against a young player (J25). A whole season out costs a quarter of that year's growth. The days out are counted in `away` on the player until the next camp. **This is our own design.**
- At every camp the staff's estimate of each of the user's players who can still grow is copied into `scouting.peaks`, with the confidence and up to three things staff saw in the season before. It is an estimate, never the true ceiling, and it is not changed later (J25).
- The user's club can set development plans through age 24. Staff review ten available regular-season games across the main club and affiliate, including healthy scratches. Reviews compare ice time with the plan and use a recorded staff estimate. Camp starts a fresh review count for eligible players. Changing skill focus in the editor uses the existing focus setting.
- A skater without a second position can learn another spot of the same kind. They earn it after dressing there at even strength and getting ice time in 40 main-club regular-season games. The count carries over at camp and between assignments. Ending the plan ends the learning.
- A main-club teammate aged 28 or older with Good or Strong leadership can mentor one player of the same kind. While both are on the main club, the player gains four morale points and counts the mentor as a close friend. A skater's growth leans toward the mentor's strongest skill at the same overall rate. Goalies get the morale and friendship effects. The career format stays 11.
- Recent play (`form.mts`) compares points per game, or save percentage, with players of the same rating and position. It needs 20 games.

## Abilities
Rules are in `abilities.mts`. There are 16 abilities in three tiers. A player can hold every distinct ability available to their position. Rating, fit and individual variation determine the starting set.
- JSON roster imports keep eligible abilities in first-valid order, with the highest valid tier for each. Import notes flag duplicates and invalid entries. An empty list gives no abilities. Omitted lists, including CSV rosters, use the normal starting rules.
- Which one a player gets depends on what stands out in the player's own ratings, on the position and on a little luck. The best tier goes to what suits best. A faceoff rating from 84 up helps a centre become a Faceoff ace, the same in every league.
- With the real lineups 8% of the abilities build on ratings below the middle for the position, 26% before J2. With invented lineups it is 12%, 13% before.
- They are reviewed every June 20. A strong season or an award can earn one or raise a tier. A player whose level has dropped slowly loses them.
- **This yearly rule is our own design.** Every NHL 27 save we have is from the same week, so how the game grants abilities over time could not be measured.
- They work in games, through the engine. See [ENGINE_API.md](ENGINE_API.md).

## Coaches and staff
Staff choose where they work, by the rules in `staffMarket.mts`. **This is our own design.** They weigh the club's place in the standings (more, the better they are), the pay against the usual pay for their rating, the years they would like, the post, the city and whether they work there already. When it adds up to 0 or more they sign. Otherwise they name terms that are enough, or refuse when no pay would do. At most 25% over the usual pay counts. After three offers that are not enough, or a refusal, they stop listening for 30 days. Assistant coaches can be offered the head coach's post. Your own staff can be extended in the last season of a contract. On July 1 those without a new one are free, and other clubs can hire them.

At training camp new people join the free staff. Up to three of them are players who stopped after the season (`secondCareers.mts`): at least 30 years old or with four seasons on record. Skaters start as assistant coach or scout, goalies as goalie coach or scout. They have the post, rating and pay of the person whose place they take, so the league's staff get neither better nor worse. A playing career says nothing about the rating. The record shown begins with the career, because the league has no seasons from before it. **This is our own design.**

Other clubs go through the same rules. From December to March a head coach of the weakest five can be fired each month (12%), and on July 1 one in the lower half (20%). Empty posts are filled within days or weeks. Clubs misjudge ratings, so the average stays near 66. About one in 25 stops working each summer.

Rules are in `staff.mts`. All effects are compared with a rating of 66, which is the average on clubs' staffs, so the league as a whole neither gains nor loses. An empty post counts as 45. The Front office page, under Staff, shows the effect of each person, and for those available the difference to the one in that post.

| Role | Effect of 20 points above average | Pay at 86 |
| --- | --- | --- |
| Head coach | +0.24 potential a year for skaters until 24, +3% skater growth, +6 morale | $3.2M |
| Assistant coach | +0.2 potential a year for skaters until 24, +5% skater growth | $0.9M |
| Goalie coach | 0.20 fewer goals against a game, +0.24 potential a year for goalies until 24, +8% goalie growth | $0.9M |
| Trainer | Injuries 9% shorter, older players decline 8% slower | $0.9M |
| Scout | Scouts 30% faster | $0.9M |

- **The sizes are our own design**, except goals against, which was measured: 0.35 ± 0.06 fewer with 95 instead of 60, in 400 pairs of games on live 0.10.0. The page assumes a straight line between.
- The engine also uses the head coach, the assistants and the trainer, but 1,200 pairs of games for each showed no clear effect on goals. The page does not claim one.
- With coaches at 85 instead of 50, drafted skaters with a potential of 80 or more peak 2.9 points higher, and 57% instead of 39% of them reach 85. Before J25 it was 2.1 points, and 55% instead of 44% (four seeds, no games played).
- Since J27 everyone has one strength and one weakness, 8 rating points each (`specialities.mts`). They follow from the person and the seed and are not saved. Both are drawn alike from the same areas, so on average nobody gains. Coaches: forwards, defensemen, teenagers, players from 20. Goalie coaches: goalies under 23 and from 23. Scouts: forwards, defensemen, goalies. Trainers: recovery, older players, injury estimates. Games, morale, pay and the speed of scouts use the plain rating. **This is our own design.**
- Fit matters as much as six rating points or more: drafted defensemen with a potential of 78 or more peak at 83.9 with coaches rated 74 who are strong with defensemen, and at 83.4 with coaches rated 80 who are weak with them (three seeds, 242 players, no games).
- Strong and weak staffs on the same players and seeds: those defensemen peak at 80.2 with coaches at 50 and 84.2 with 85. Scouts at 50 miss a prospect's potential by 3.3 to 4.5 points on average, at 85 by 1.7 to 2.4. A trainer at 50 turns a 30-day injury into 30 days and one at 85 into 26. Over five short seasons with whole staffs at 50 or 85, morale is 50 against 60, and 67.4% against 68.8% of the players are still with the club a year later (five seeds, 13,600 player seasons). That last difference is too small to be sure of.
- Advice on a recall (`advice.mts`) changes nothing and is not saved. The head coach says yes when the player would dress in the best lines ahead of someone rated lower, or when the club is short at the position. The assistant coach, or the goalie coach for goalies, uses the numbers of growth: up to 25 a recall is worth it when the expected minutes or starts teach more than the affiliate. After 25 it makes no difference, so the answer is yes. The trainer wants 13 forwards, 7 defensemen and 2 goalies who can play, and counts those expected back within a week. They look again after 5 club games, after 10, and at the next medical check or in 14 days. **These limits are our own design.**
- Specialities leave the league level. Four leagues over 15 seasons (seeds 101 to 104, 24 games, stand-in), last eight seasons without and with them: all players 82.9 and 82.9, every line and pair within 0.3, players rated 90 or more 78 and 77. Starters were 87.7 and 87.1 there, which was chance: over 30 seeds the best 15% of drafted goalies peak at 87.3 and 87.2. Drafted players who reach 90, a class: 8.6 and 8.4, plus or minus 0.3 (24 seeds). Not measured with the live engine or 82 games.
- The goalie coach is still the best value by far. That is set in the engine and by the pay in `create.mts`.

## Morale and trade requests
Rules are in `morale.mts`. Morale moves every Monday, about two thirds of the way in a month, toward a target built from role, results, pay, home, coaching, recent play and chances to win. The player page shows the reasons, where morale is heading and, for your own players, what helps.
- A role is judged by the games since the latest Monday that lies at least 5 games back, up to four Mondays. Ice time counts by game. Games missed through injury, or before a player joined the club, do not count. Before J10 the whole season counted, so a third of the players said to hardly play had played most of the last month.
- "Feels underpaid" shows only in the last season of a contract, when talks are open, and ends with a signed extension. "Wants a chance to win" ends once the club is in a playoff place after 20 games.
- You get a message when a player rated 76 or more falls below 40, with the main reason and what helps.
- Recent play compares a player with others of the same position. Before J10, centres and wingers were one group.
- Captains (`leaders.mts`, J24): every club has a captain and two alternates, never a goalie. Leadership from 0 to 100 follows from age, full seasons in a row with the club, personality, place in the team and, for three in ten players, speaking up. It is worked out each time and not saved. A career that starts with real players knows nothing of their years with a club before it. What a club's leaders do is compared with a usual club: strong ones take up to 22% off what losing costs and add up to 5 for players under 23, weak ones do the opposite. The C is worth 5, an A 2. Losing the C costs that player 15 and a captain leaving during a season costs the others 6, both fading over 60 days. A user who names nobody gets the choice of the staff on the first Monday, and two weeks after a captain left. Over three seasons in three leagues, average morale is 59.8 with leaders and 60.0 without, trade requests 51 and 53. Without the comparison to a usual club, morale rose by 1.5 and requests fell by a third. All of it is our own design.
- Close teammates and trades (`friends.mts`, J24): a player has up to three close teammates, from full seasons together (8 each, up to four), recent games on the same line or pair (up to 25), the same home country (14 when at most four on the team come from there, otherwise 4) and an age within two years (6). It takes 30. This is worked out each time and not saved. A trade costs a close friend 8. When a club sends a player of 78 quality or better and gets nobody within 3 of that, regulars from 30 without a championship lose 6, and those of the buying club gain 6 when they get one that way. Leaders lose 6 over such a trade or when another leader goes. Each player takes a trade once, for the first of these that fits, and then does not mind the captain leaving as well. Veterans who already want a chance to win do not mind selling on top. It fades over 60 days. Everyone's own personality weighs it. Close teammates of a leader who is healthy and hardly plays lose 4. Injuries and suspensions never count as sitting out.
- Over three seasons of 41 games in six leagues, average morale is 60.2 with this and 60.3 without, and players ask for a trade 101 times instead of 76. None of them names a trade as the main reason. Without the buying side and the rule on veterans who already want to win, it was 121 or more.
- Morale does not change how a player plays in a game. It changes growth, contract talks and who wants to leave.
- Each player has a nature, fixed, invented and not saved: ambitious (role counts half more), competitive (results), loyal (home and years with the club), easy-going (complaints count for 60%), hot-headed (everything counts 30% more) or balanced. The player page shows it. **This is our own design.**
- Four wins or losses in a row are felt until the streak ends.
- A regular who was dressed for less than half of the last five to seven club games complains at once, with a message, and loses six points on top.
- Late in a season the middle half of the players lies between about 47 and 75. Before J16 it was 58 to 67. Measured with seeds 1 to 3 on the stand-in.
- Under 16, a player rated 76 or more may ask for a trade. That player will not discuss an extension, can be traded despite a no-trade clause, and is worth 15% less in talks. The request ends when morale is back at 42 or after a move.

### Rumors

`franchise/rumors.mts`, every Monday after morale has moved. A rumor is saved in `League.rumors` (optional, the last 12) and has to be true on its day.

- Unhappy: morale under 30, good player, no trade request yet. The reason told is the strongest one in the morale list: losing, coaching, a broken promise, a trade, the room, the contract or the role.
- Shopped: the club let its head coach go in the last 45 days, is rebuilding or is out of the race. The player is not on the trade block. While the rumor is open (6 weeks) the player is available, also a star, the club asks 8% less, and other clubs may trade for the player first.
- Rare: 13% on a Monday, 50% in the three weeks before the deadline, 30% before the draft, at least 3 weeks apart, and nobody twice in a while. Four careers of one season each (`quickEngine`, 32 clubs) had 1, 2, 4 and 3 in the whole league. Of these 10, 3 ended in a trade and 1 in a trade request.
- The draw uses the seed and the date, not `l.rng`.

## What changes the asking price
The rating sets the price. These are added, and the contract page lists them:

| Reason | Effect |
| --- | --- |
| Special abilities, compared with others of that rating | -12% to +20% |
| Last season's play | up to 10% either way |
| Awards in the last two seasons | +6% each, at most +15% |
| Hometown discount | -2% to -17%, most for players who want to play at home |
| Wants to play at home, and you are not home | up to +5% |
| Wants to win: your place in the standings | up to 12% either way |
| Wants a big role: compared with your lineup | -10% to +12% |
| Wants the most money | up to +4% |
| Wants security | up to -4% |
| Loyal: 4 or more seasons and content | up to -10% |
| Unhappy with the club | up to +38% |
| Open to every club, not only the one the player is with | +5% |
| You broke a promise to this player | +10% |
| Aged 31 or more, no championship, and the club is contending | -7%, not for players who want to win |
| Over 28 and the club is rebuilding | +8%, not for players who want to win |

NHL 27 pays players with more abilities more at the same rating. The other sizes are design choices. In original leagues one player in eight has a home club. For imported saves it comes from the birth town, only where one club is clearly the nearest.

## Retirement
Decided when a contract ends, from age 33. Older and weaker players stop sooner. Nobody retires during a contract. Unsigned players may also stop at camp.

## Draft classes
Each class has its own strength and depth, and since J9 its own positions. About 25 of 248 start with a ceiling of 85 or more. Ceilings then move once a year until 24, so some first-rounders fail and a few late picks break through. Followed without clubs, about 81% of the first round and 18% of rounds 3 to 7 reach 78 or more with average coaches. Before J25 it was 80% and 18%, before J6 86% and 14%.

A class that is strong at one position is weaker at others. Each number below is the range that eight in ten of 600 classes fall into.

| In a class of 248 | Before J9 | Now |
| --- | --- | --- |
| Potential of 85 or more | 17 to 33 | 15 to 35 |
| Share of defensemen in the best 32 | 22 to 44% | 19 to 50% |
| Centres with 82 or more | 3 to 10 | 2 to 12 |
| Defensemen with 82 or more | 6 to 15 | 5 to 17 |

The Draft page and a message at camp say in words how strong a class is at the top, how deep it is and which positions stand out (`draftClass.mts`). They give no ratings and name nobody. "Strong" and "weak" are each said of an eighth to a fifth of all classes.

Measured over 30 seasons in four leagues, averages of the last ten years, against the same run before J8: line averages differ by up to 0.6, players rated 90 or more are 57 in both, and rounds 3 to 7 hold 29% of roster places in both.

## Scouting
Rules are in `scouting.mts`. All sizes are our own design.
- Your scouts report a range for the overall and the potential. It always holds the true rating and never closes on it. The potential of an unseen prospect has a range of about 32 points, and of a fully scouted one about 5.
- Boards (`draftRoom.mts`, J32) show each scout's own ranking of the prospects they watched, from their saved opinions, beside the ranking of all together. Scouts disagree from 12 points between the highest and lowest potential: with a class well scouted that is a fifth to a third of the prospects. Other clubs do not use the boards.
- Needs compare what every club has at centre (4), wing (8), defense (6) and in goal (2) three years ahead, by the projections of the user's staff. From 31 a player counts a point lower a year and from 38 not at all, and someone who can sign anywhere this summer counts for half. The lowest quarter of the clubs is thin at a position, the highest quarter deep. Over six leagues with the same players grown for three years, thin positions averaged 81.6, fine ones 83.7 and deep ones 85.6. M37 and M38 can replace this.
- Mock drafts (`mocks.mts`, J32) are written on January 15, the day after the trade deadline, and on draft day once the order is set. The media use public opinion, which settles as the season goes on; the staff use the user's own reports and the user's shortlist. Both take the order of the standings, who owns the picks and, by one point, where a club is thin. They never read another club's board, draw nothing at random and change nothing about the draft. Over six leagues the media named 15, 18 and 20 of the 32 first-round picks in their three versions, and the staff 24 each time. Perfect ratings would name 25. The right club is mostly luck: about one of 32 for the media. The versions stay as written until the next class arrives. All of it is our own design.
- Each scout watches four prospects a day in the assignment. With everyone there at 95% or more, the scout helps out everywhere.
- From 80% on, scouts can tell whether a prospect learns quickly or slowly, and rank accordingly. See Ratings and growth for what learning does.
- Other clubs do not scout. Each has its own opinion of every prospect, up to 4 points off, and does not know how a prospect learns.

240 drafts for each row, picking 16th in every round, by the scouts' ranking. The last columns are the overall at 26. The picks of rivals near that place reach 70.6, and 21 to 22% of them 78.

| Your scouts | Before J8 | Now | 78 or more, before | Now |
| --- | --- | --- | --- | --- |
| None | 70.3 | 70.0 | 17% | 16% |
| Three rated 66, everywhere | 70.9 | 70.6 | 19% | 18% |
| Three rated 90, everywhere | 71.2 | 71.8 | 21% | 24% |
| Three rated 66, on a shortlist of 40 from January | 70.8 | 72.0 | 20% | 28% |
| Three rated 90, on that shortlist | 70.9 | 72.5 | 21% | 29% |

## Tools
- `scripts/leaguelab.mjs [careers] [seasons]` measures all of this. It uses a score-only stand-in unless `--engine=live` is given, so do not judge games by it.
- `scripts/tunelab.mjs [games]` sets the live engine beside `docs/validation/nhl27-targets.json`.

## Known gaps
- Rounds 3 to 7 fill 27 to 29% of rosters after 24 seasons or more, 21% before J6. In NHL 27 it is about 30%. Only about 1% of them play four years after the draft.
- Careers made before abilities existed get them on the next June 20.
- In careers using M26 rules, clubs favour depth and expiring contracts in trades. A player rated 88 or higher is available after a request, in a rebuild or in the last year before unrestricted free agency without an extension. See [M11](validation/M11-trades.md).
- CPU clubs send players down without waivers. Session M26.
- Clubs have no memory of each other and there are no three-way trades.
- The user is not held to the salary floor.
- The engine has fewer faceoffs than NHL 27 (69 a game, 86 there) and fewer assists. Going all the way on faceoffs would slow a watched game.

## Who fills the rosters, before and after 0.2.3

8 careers of 32 clubs for 21 seasons on the stand-in, seeds 1 to 8, at the last camp. "Wider" let players with ceilings up to 76 bloom late, at 5% a year. It was not used, because fourth lines climbed again.

| | Before | Now | Wider |
| --- | --- | --- | --- |
| Roster places from round 1 | 63.4% | 61.2% | 60.1% |
| From round 2 | 20.1% | 15.7% | 19.7% |
| From rounds 3 to 7 | 15.9% | 22.1% | 19.1% |
| Fourth line (target about 77) | 78.2 | 78.0 | 79.5 |
| First line (target 88) | 88.4 | 88.1 | 88.1 |
| Players rated 90 or more | 64 | 57 | 66 |
| Players under 23 | 8.7% | 8.6% | 9.0% |
| Picks from rounds 3 to 7 with three seasons on a roster | 6.8% | 9.5% | 8.7% |

The last row covers classes with nine camps behind them.

## Ratings, measured on 24 December 2026
On the scale used until 0.1.3. For today's, see [SIMULATION_REALISM](SIMULATION_REALISM.md).

7 careers for 11 seasons on the stand-in, made just before home clubs were given priority for their own players. A 6-season run after that change gave the same ratings. NHL 27 is one save, put on the project's scale.

| | Season 1 | Season 5 | Season 11 | NHL 27 save |
| --- | --- | --- | --- | --- |
| Average overall | 79.6 | 80.4 | 80.6 | 79.6 |
| Spread (standard deviation) | 4.6 | 4.6 | 4.3 | 4.6 |
| Rated 90 or more | 26 | 30 | 25 | 29 |
| Rated 85 or more | 115 | 133 | 125 | 106 |
| Have an ability | 65% | 68% | 66% | 46% |
| Trade requests in the season | 2 | 6 | 14 | not measured |

The live engine on new leagues: 5.97 goals (NHL 27 6.03) and 66.2 shots (66.5) in 1,200 games.

## Trades and contracts, measured before the ratings change

| | Before | Now | NHL 27 save |
| --- | --- | --- | --- |
| Trades between other clubs, a season | 0 | about 60 | not measured |
| Best unsigned player at camp | 91 to 95 | 72 to 74 | 80 (in season) |
| Clubs under the salary floor | 5 to 8 | 0, once 2 of 32 | 0 |
| Payroll, share of the cap | 85% | 91% in season 7 | 92% |
| Players over 34 | 4.5% | 11% in season 7 | 12% |
| Players rated 90 or more, season 1 to 6 or 7 | 18 to 41 | 15 to 26 | other scale |

- League rows: 6 careers for 6 seasons before, 5 careers for 7 seasons now, on the stand-in (`league-long.json`). A run of 7 other careers for 10 seasons, made just before the last camp fix, reached 31 players rated 90 or more and then slowed.
- `careers-0.4.0.json`: 2,133 games on the real engine with 8 clubs, no failed games and no broken rules.
- `league-live.json`: 4 full leagues of 32 clubs on the real engine, up to 2 seasons, made before the last camp fix.
- `engine-0.4.0.json`: 1,968 games. Goals 6.16 (NHL 27 6.03), shots 66.3 (66.5), save percentage .912 (.911), power play 20.0% (18.9%).

## Career history
Rules are in `legacy.mts`, and the pages are under League, History.
- Records are kept for each club, for one season and for all seasons together: points, goals, assists and a goalie's wins, three names each. They are counted from the results of the games, so a traded player's season is split between the clubs. Careers begun before this version start from the season lines of active players, which name only the last club of a season.
- A number is retired for a player who stops after six or more seasons with one club and was rated a star at the peak. **This is our own rule.** Other clubs decide at once. For your club you decide. Whoever arrives with a retired number gets the next free one within a day.
- A past season shows its series and ten leading scorers. Seasons from before this version have neither.
- A draft is shown again five seasons later, in the order of each player's best overall.
- Two clubs that met more than once in the playoffs are rivals. It has no effect on games.
