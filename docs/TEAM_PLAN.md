# Team plan: Michael and jsim19

Working paper for the two of us. It is not part of the packaged game. What was done up to 0.5.4: [history](archive/TEAM_PLAN_TO_0.5.4.md).

The work is cut into **focused sessions**. A session looks at one thing, makes it work, and checks what that thing touches. When it is done you merge it and publish a beta. **Nobody waits for the other.**

- Michael's sessions start with **M**: real players, the ice, and the clubs' decisions.
- jsim19's sessions start with **J**: abilities, development, staff and the draft.
- Sessions have no version number. The next beta number is given when something is published, so being ahead or behind changes nothing.

## Where we are

Updated 2026-12-28, after 0.5.4-beta.34.

**Merged:** M1 to M8, M11, M12, M16 to M23, M26, M27, M29, M30 and M32, M34 to M36, M42 to M46, M49 and M50, J1 to J34, and beta updates that download only changed files. The list with its goals is in the [archive](archive/SESSIONS_BETA_1_TO_4.md).

**Shared files:** J13 and J18 show texts from Michael's files, and M26 changes the lottery in `scouting`. Ask the owner first.

**Current priorities:** See the hockey operations roadmap below. The contributor tracks are independent.

**Next:** the 17 complaints of the first test. [REALISM_PLAN](REALISM_PLAN.md) has the cause and the numbers for each, [PLAYER_FEEDBACK](PLAYER_FEEDBACK.md) what players of other games say, [LEAGUE_RULES](LEAGUE_RULES.md) where our rules differ from the NHL.

Before publishing, run Publish on main with publication off. Both packaged smoke runs must find the GitHub button without credentials. Test a private account on Windows against a newer published version, including disconnect, cancellation, relaunch and an existing career. Publish the indexed SHA256SUMS.txt and matching portable ZIP together. CI requests just four ZIP header bytes from the previous release to detect broken range support. Verify a changed file, an addition and a deletion. Keep the installer for first installs. Beta.4 users need one manual upgrade.

## Sessions

Take your own list from top to bottom. A session that turns out too big is split, and the rest becomes a new one. "Now" is measured. A target without a source is our own choice and says so.

### Pipeline

| Stage | Michael | jsim19 | Beta is ready when |
| --- | --- | --- | --- |
| **A** Trust the game with my club | M17, M18 | J13, J18 | A season can be simulated without losing a regular, and each stop shows a recap |
| **B** The ice is the NHL | M22, M19, M20 | J14, J17 | League totals are inside the NHL ranges of M22 |
| **C** Every career is different | M21, M23, M26 | J19 | Two seeds give different stars, caps and records |
| **D** People with their own will | M11, M12 | J15, J16 | No single offer wins every contract, and stars rarely move |
| **E** A bigger league | M24, M25, M13 | Full season by hand, issues | 32 named AHL clubs, and a day simulates as fast as before |
| **F** Later | M9, M10, M14, M15 | – | – |

**Decided by Michael on 2026-12-26:** scoring is tuned to the real NHL, not to NHL 27 (M22). Where the two differ, the NHL number wins.

Some sessions wait for others: M21 waits for J14. J15 waits for M12 and M19. M25 waits for M24. If yours waits, take the next one. M22, M19 and M20 each need a new engine number, one after the other. Everything else is free.

### Hockey operations roadmap, agreed December 27

Michael works in this order, one branch and one published beta per session. **M34 → M42 → M35 → M36 → M49 → M43 → M50 → M44 → M45 → M46 → M33 → M51 → M24 → M37 → M38 → M39 → M25 → M47 → M10 → M40 → M41 → M13**. Measure M13 performance throughout. Resume M28, M9, M14 and M15 after this work, respecting dependencies. After J23, jsim19 takes J31 → J26 → J25 → J27 → J33 → J32 → J34 → J24 → J28 → J29 → J30. All of these are built. What is left of each is under Open for jsim19 below. M48 awaits a decision. The tester priorities below expand the earlier rows with the same numbers. Each contributor owns their implementation. Agree together before touching the other's files.

| Michael | Problem and change | Acceptance check |
| --- | --- | --- |
| **M34** Owner review (built) | Initialize the actual market first. Use division qualifiers and wild cards. Count youth appearances for the team and age on game day. | All 128 starts recalculate consistently. A birthday or trade cannot erase earned games. The review matches the actual bracket. |
| **M35** Ownership and mandates (built) | Give owners persistent priorities, patience, ambition, spending and involvement. Agree a multi-year direction at camp with a counterproposal and cost. Review at game 20, midseason, deadline and year-end. | Rebuilds can succeed without a playoff berth. Contenders pursue the playoffs. Show partial credit, resources and reasons. No duplicate penalties or dismissal before M41. |
| **M36** Business operations (built) | Delegate prices by default. Optional executive policies weigh access, renewals and premium demand. Separate committed seats and flexible inventory. Explain cash, cap and operations. | Different markets choose different policies. Sold tickets keep their price. A GM can advance without touching prices. Investment requests change available staff resources. |
| **M33** Opening payroll | Resolve the five clubs in the December snapshot using verified reserve, retention and cash information. Mark missing evidence. | Reconcile all 89 adjusted hits, including cash and two-way assumptions. Preserve the published player charges. |
| **M24** Roster validation | Complete the remaining checks on M32's expanded roster. | Measure creation time, league strength, positional depth and eligibility on all 32 clubs. See Stage E. |
| **M37** Roster planner | Extend Payroll into three to five years of lines, goalies, prospects, projected growth, rights, qualifying offers, waivers, extensions, buyouts, retention, picks and vacancies. | Preview a recall, trade and unsigned extension under low, base and high cap paths. Same result as the real move under fixed assumptions. No save or RNG changes. |
| **M38** Organizational identity | Separate owner, GM and coach preferences for risk, youth, loyalty, systems, physical play and term. Track needs, time horizon, private availability and rejected offers. | A buyer and seller price a rental differently. No unchanged repeated offer. Turnover can change direction. CPU clubs observe the same budget and mandate constraints. |
| **M39** Pro scouting | Search by role, shot, minutes, cost and control. Request reports with acquisition cost, fit, comparable alternatives, recency and confidence. Coordinate with J26. | Find a right-shot penalty killer under $4M. Further viewing can change the recommendation without revealing hidden potential. |
| **M25** Affiliate management | Add usage agreements and AHL team management to Stage E. Coordinate player plans with J25. | Compare fourth-line NHL use with first-line AHL minutes. Follow ten games, recall, reassignment, injuries and playoffs. |
| **M10** Adaptive coaches | Pick systems to fit the roster, revise with evidence and show the costs. Wait for J22. | Compare fitted and unchanged systems with paired seeds, preserving prior replays and NHL ranges. |
| **M40** Delegation | Let staff recommend, act within limits or ask first on lines, starts, recalls, scouting and talks. | Log rationale and reversibility. No unauthorized waiver, promised-role change or missed deadline. GM-only seasons remain playable. |
| **M41** GM careers | Contracts, interviews, reputation, extensions, offers, dismissal, unemployment and rival executives. | Recover from dismissal by accepting a job at another club. Keep prior decisions and achievements. Dismissal stays optional. |
| **M13** Performance and durability | Profile archive growth with expanded rosters and long careers. Check save status, failed writes, restore, offline updates, sorted-list context and keyboard flow. | Season 20 within 1.3 times season one on the same machine. Report save size and stalls. Restore an old backup and finish an offseason by keyboard. |

| jsim19 only | Problem and change | Acceptance check |
| --- | --- | --- |
| **J24** Leadership and relationships (built) | Add captain influence, leadership groups, friendships, veteran reactions to a rebuild, personality differences and coach disagreements. | A trade or healthy scratch has explainable consequences. Injury absence is treated differently. No repeated penalty for one incident. |
| **J25** Development plans (built) | Set skill focus, playing league and main-club ice-time or starts targets. Add a second position or a mentor. Affiliate lines await M25. | Staff review actual use every ten eligible games. Count 40 main-club games in the new position and check that mentoring rests when either player is sent down. |
| **J26** Scouting uncertainty (built; the connection to M39 is open) | Add independent staff assessments, recency and disagreement. Connect draft reports to M39 and development. | Old reports retain what was known then. A second look changes confidence. Show alternatives without exposing the true ceiling. |
| **J27** Staff personalities (built; the connection to M40 is open) | Build staff specialities, differing recommendations and explanations connected to M40. | Two staff can disagree about a recall. Show evidence, limitations and the next review date. |
| **J28** Agents and negotiations (built) | Remember clients, past promises, counteroffers and trust. Coordinate the interface to Michael's negotiation rules before integration. | A broken commitment or good relationship changes the next conversation and explains why. |
| **J29** League stories and decisions (built in two parts) | Home shows a weekly briefing with deadlines, ways to act and staff opinions, plus a weekly medical report. Inbox shows all opinions in Decisions. Supporter opinion apart from owner trust and questions that return with new evidence remain open. | Check that every open question is shown or counted in 30 days of play. Check staff opinions and medical reports. Delegate coverage remains open. |
| **J30** Historical legacy (built: trades, former players on staff, rival GMs) | Preserve original reports and rationale, track picks to players, former players becoming staff, records and rival executives. | Review a deadline deal a year later using only information available then alongside actual results. Keep career history across GM moves. |

**Joint milestone.** Play the same deadline from each side. Three points out, a top-four defenseman is injured. Compare a rental, an AHL recall and a player under control. Show ice time, the veteran who sits, waiver and cap costs, the protected first and the owner's response. Revisit the choice in June and July. Ask five testers to explain priorities and two viable moves before advancing. Aim for four who can predict the review unaided. Track interruptions. Defer construction, concession menus, press events and additional leagues until these decisions carry forward.

### Tester priorities, December 27

These are test cases and assignments. Reproduce reported bugs on the latest beta before changing rules. Record the save version, phase, club, resolution, seed and steps, without committing a tester's save. Split work at the ownership boundary. Each contributor takes the next unblocked item in their own queue.

| Michael | Work and evidence | Acceptance |
| --- | --- | --- |
| **M43** Lines layout (built) | A tester saw player boxes change size on hover. Repeat with long names, photos, dual positions and a selected player. | At all four supported sizes, compare box bounds before, during and after pointer and keyboard preview. No row movement, clipped names or changed selection. |
| **M44** Draft assets (built) | Creation issues three draft years and season rollover adds year three. Distinguish a hidden fourth year from missing picks after three seasons. Trace signed players reported under unsigned picks with J31. | Reconcile the ownership ledger, trade lists and draft order through five rollovers and reloads. Include traded and conditional picks. Show the horizon and the reason a pick is unavailable. Distinguish existing future obligations from newly tradeable picks. Never fabricate or duplicate assets. |
| **M45** Viewer preferences after J23 (built) | Check saved preferences in a second game and after restart. Replaced the original 1–120× menu with 0.5×, 1×, 1.25×, 1.5×, 1.75×, 2×, 4×, 8× and 16×. | Persist viewing mode, speed and replay preferences locally. Test all speeds, keyboard steps, old settings and pause. Coaching and replay digests stay exact. Preserve accelerated test playback. |
| **M46** Game summary (built) | Compare the final screen after watching, simulating and replaying with Summary. Show score by period, decisive plays, goalie line, special teams, injuries, and links to the box score and next action. | The same game tells the same story on all paths, including overtime and shootouts. No duplicate scoring events. Fit 1024×768. The series and Home already open games. Summary now links back to the series. |
| **M33** Extension audit alongside opening payroll | Check each active deal and separately each announced future extension against dated PuckPedia records and club announcements. Store source dates and unresolved gaps offline. | An extension begins in its correct season, cannot be negotiated twice, survives reload and appears in projected commitments without inflating the current cap. Reconcile all clubs and preserve old careers. |
| **M47** Playing hurt after J34 | Use medical clearance, injury location and severity for temporary skill and workload effects. Handle player requests, GM decisions, staff objections, health risk and return dates. Review documented NHL playoff cases before tuning. | Compare rest with limited use, recurrence and multiple injuries. Hard medical exclusions remain absolute. Show estimated impacts and risk before deciding. Recovery removes only temporary effects. Freeze and version any changed engine and verify old replays. |
| **M48** Alternate timelines, decision pending | Testers want identical choices in copies of a save to yield different outcomes. Automatic divergence conflicts with seeded replay. Proposed option to branch a copy with a separate recorded future seed. | Resolve the design before implementation. Preserve prior games, original save and repeatability within either branch. Measure variation over many branches. No clock or unseeded randomness in simulation rules. |

| jsim19 | Work and evidence | Acceptance |
| --- | --- | --- |
| **J31** Unsigned picks (built) | Scouting currently lists every owned player with rights status. Trace reported unexpected names back to signing, import, trade, draft and expiry with M44. | Signed and expired players leave immediately. Separate acquired unsigned rights from own picks and show origin, draft year and deadline. Reload and repeat. |
| **J26** Uncertain projections (built: prospects, then drafted and signed players) | Knowledge currently reaches 100 and estimates are centred around hidden potential. Separate coverage from confidence. Allow stale, biased or wrong staff ranges at every age. | A weak scout can project 92–99 for a player who peaks at 75. No guaranteed potential, even at full coverage. Check interval accuracy by scout quality. Audit cards, compare screens, sorting, exports and CPU decisions for leaks with M39. |
| **J25** Evolving development (built, in two parts: the rules, then the yearly history) | Replace a fixed destination with development paths affected by opportunity, health, coaching, learning and seeded surprises. Preserve historical estimates. | Compare paired cohorts and late bloomers over ten seasons. Better staff materially change the odds without guaranteeing outcomes or inflating league talent. |
| **J27** Consequential staff (built: specialities and advice on recalls; acting for the user is M40) | Connect evaluation, development, recovery and retention to staff quality, specialities, fit and budget. Coordinate authority and recommendations with M40. | Compare strong and weak groups on the same players and seeds. Measure scouting misses, progression, availability and roster continuity. Explain tradeoffs and dissent. |
| **J32** Draft room after J26 (built: boards, needs and mock drafts) | Maintain a board per scout, a consensus board, and separate simulated media and staff mock drafts. Review positional needs with staff throughout the season using M37 and M38. | Scouts can disagree on upside, fit and need. A trade can change priorities. A mock predicts other clubs, while a board ranks targets. Preserve dated versions without future knowledge. |
| **J33** Season events (built) | Make Home follow training camp, opening night, deadline, playoffs, lottery, draft and free agency. Start with the playoff series, a skippable lottery reveal and a direct draft board with the clock and next pick. | Play through each transition, including a non-qualifier. Resume mid-event, support keyboard and reduced motion, never reroll the lottery. Link to Summary and the next decision without popups. **Done:** Home by stage, the page of a playoff series, the lottery and the draft board with the clock and next pick, all read from the career by `events.mts` without a new saved field. M46 connects Summary through the existing game links. The board per scout, consensus, mock drafts and needs belong to J32. |
| **J34** Medical reports (built) | Classify playable and unavailable injuries, multiple conditions, uncertain recovery windows and staff confidence. Define the handoff to M47 before implementation. | Medical estimates can disagree. A weaker staff gives less precise forecasts. Show player preference and professional pushback, with review dates. Verify safe exclusions and restored health. **Done.** Handoff to M47: `conditionsOf` in `medical.mts` gives every condition with its place, the true day it is healed and `clearedFrom`, the first day a player could play with it. Head injuries and torn ligaments are never cleared early. `medical` is what the user may see, and `talk` has the player's wish and the staff's answer. Lasting effects, recurrence and playing hurt are M47. |

**Open for jsim19.** Most of it waits for a session of Michael's.

- J25: lines of the affiliate wait for M25. The match engine does not know second positions, so a winger who learned centre still loses a little there in a game. Michael decides.
- J26: asking prices, trade values, signings of other clubs, the roster export and the draft class text still use the true potential. Michael decides who changes that. The user's scouts pick about 2 points better in the top five than other clubs.
- J27: staff who act for the user are M40.
- J29: supporter opinion apart from owner trust, and questions that return with new evidence.
- J30: a career history across clubs needs M41. General managers who change clubs do too.
- J34: playing hurt is M47.

### Stage A

| Session | Now | Build | Done when |
| --- | --- | --- | --- |
| **M17** Roster assistant (built) | If all 32 clubs used it on opening day, 34 players at 17 clubs would go on waivers, one rated 83 in some seasons | Count forwards together. Show the moves with reasons and let the user approve each. Prefer players who need no waivers. "Never send down" for a player. Simulating to the end of a phase uses the same rules and keeps saved lines | No club loses a better player than one who stays at that position. 20 seeds run a whole phase without a regular on waivers. Saved lines return when a player is healthy |
| **M27** Player cards and previews (built) | Lists showed only numbers. Messages had no player. Games that were not played could not be opened. Eleven steps asked in a popup. Owner and Settings fell off the menu in a 1,440 to 1,600 wide window | A card beside every list, on trades, lines and messages. A large card on the player page. A preview for every game to come. Every question is asked on the page | Every page opened with pictures and without. A test finds no popup | 
| **M18** Goalie plan (built) | User's starter 80 to 82 games in 6 of 7 seasons. Others: median 67 to 70, most 79 | Workload setting: 45, 55 or 62 starts. The backup starts one of two games on consecutive days. Fatigue adds up over 14 days. CPU clubs choose by the gap between their goalies | Median starter 50 to 55 games, four to six goalies with 60 or more, nobody above 66. In 2024–25 [five played 60 and the most was 63](https://www.hockey-reference.com/leagues/NHL_2025_leaders.html) |
| **J13** Recap and inbox | Nothing opens after a simulation. The inbox is the last section of Home and has no answers | After one game: score by period, goals, three stars, injuries. After more: record, place in the standings, best and worst three, injuries, moves. Inbox first on Home, with answer buttons. Separate league news from club news | **Done.** Every simulation ends in a recap, and one switch turns it off. Offers are answered without leaving Home |
| **J18** Hockey wording in the game | 7 texts say "defender" and about 29 say "match". Others say "the market", "title", "crowd" and "level" | Replace shown texts by [HOCKEY_TERMS](HOCKEY_TERMS.md). Keep code names and saved values such as "Full match". Michael agrees to the texts in his files first | **Done** outside Michael's files. `tests/js/shownTexts.test.cjs` reads the shown texts and finds none of the words, except the seven of M28 |

### Stage B

| Session | Now | Build | Done when |
| --- | --- | --- | --- |
| **M22** NHL scoring levels (built) | The engine was tuned to NHL 27, not the NHL: 70 shots a game and .916. The NHL has 56 and .900 | Use [NHL 2024–25](https://www.hockey-reference.com/leagues/stats.html) as the target wherever it has a number. Fewer shots, better ones. More goals by defensemen | Over 2,400 games: goals 5.9 to 6.2, shots 54 to 58, save percentage .897 to .903, power play 20.5 to 22.5%, goals by defensemen 13 to 16% |
| **M19** Ice time (built) | Every club uses 29.5, 27, 24 and 19.5% for its lines | Shares for lines and pairs. More, normal or less for a player at even strength, on the power play and on the penalty kill. Show target and actual minutes | Actual minutes are within 1:00 of the target over 10 games. A forward at 24 minutes is measurably slower in the third period |
| **M20** Injuries (built) | Forwards on 17 minutes or more 6.1 injuries per 1,000 games, under 13 minutes 3.7. The one who hits is never hurt | Risk for hitters and fighters. Less from blocked shots. A hidden durability trait. Return dates that can slip | Per hour, physical fourth-liners are hurt at least 1.3 times as often as skilled first-liners (own choice). Forwards at least as often as defensemen. About 10 injuries per club stay |
| **J14** Ceilings | Aged 24 to 26, 65% have two points or less to gain. From 27 nobody has any | A ceiling that can be reached and a likely level that growth heads for. Room until 29 for some. The user sees a range | **Done.** Median room 3 to 4 points at 24 to 26. One in five reaches his ceiling (own choice). Line averages move less than 0.5 in 30 seasons |
| **J17** Staff negotiations | Anyone within the budget signs at once | Staff weigh pay, years, the standings and their role. They refuse, counter or leave. Extensions. CPU clubs fire and hire | **Done.** A bottom-five club is refused by most coaches rated 85 or more. A coach can be lost to another club |

### Stage C

| Session | Now | Build | Done when |
| --- | --- | --- | --- |
| **M21** World variation (built) | 726 of 726 players equal in two careers | New career offers Real, Slight (standard) and Large. Slight: attributes ±1, ceilings ±2 to 4. Large: ±3 and up to ±8. No editing of players: Michael decided on 2026-12-27 that it is not part of the game | In Slight, 15 of the best 20 are still in the best 20. Real plays as today |
| **M23** Salary cap (built) | 4% every year | Growth from the seed: 2 to 7% in most years, flat in about one of ten, a fall or a jump rarely. A forecast in January that can be wrong | 30 seasons differ by seed. No CPU club is over the cap on opening night |
| **M26** NHL league rules (built) | [Rules, sources and remaining differences](LEAGUE_RULES.md). Check opening payrolls with `node scripts/m26lab.mjs` | 84 games, 7 and 6-year contracts, division playoffs with wild cards, NHL lottery, waiver exemption by signing age, 50 contracts and the floor for the user, waivers for CPU clubs. For new careers only | Every line in LEAGUE_RULES says "same" or gives the reason. Old careers keep their rules |
| **J19** Career history | A page with champions and awards | Franchise records, a season page, retired numbers, drafts looked at again after five years, playoff rivalries | **Done.** After 10 simulated seasons each page has content, and the save grows by less than 5% |

### Stage D

| Session | Now | Build | Done when |
| --- | --- | --- | --- |
| **M11** Trades and movement (built) | 22% of players rated 88 or more change club each year. After three years 48% are with their first club. 56 to 83 trades a year | First count real rosters on two opening nights. Trade depth, expiring contracts and picks. A star moves only after a request, in a rebuild or without an extension | Under 10% of stars move a year (own choice until counted). 100 to 150 trades. No trade can be repeated for profit |
| **M12** Negotiations and free agency (built, by jsim19) | Opens 4 to 12% over the price, signs at 90 to 97% of it. No rival offers. Arbitration can award more than the 20% maximum, and the club then lets a star go for nothing | Two or three priorities for each player: money, term, role, winning, home, security. An agent's style. Rival offers with a deadline. A failed negotiation costs something | **Done**. Of 200 players, 72 to 76% would sign for terms 10% or more apart with two clubs. 97% of the opening price signs 42 to 45%, before 100%. No award goes over 20% of the cap |
| **J15** Promises (built) | None | A line, minutes, power play, penalty kill, starts or a playoff push, as a line in the offer. It lowers the price only if the player wants it | **Done**. The game checks every promise in every game. A broken one costs 12 morale, 10% on the next contract, and halves what your other promises are worth |
| **J16** Morale | Middle half of players 56 to 67 | Larger effects of role, streaks and promises. Personality. Changes after events, not only on the first of the month | **Done**. Promises came with J15. Middle half about 45 to 75. A benched regular complains within 14 days, with the reason |

### The game view

Michael lets jsim19 change `engine/`, `sim/engine/` and `sim/match/` for these four sessions. They are done in order, and each has its own pull request. J23 may redesign the page, but keeps the controller, the playback and the engine contract.

| Session | Now | Build | Done when |
| --- | --- | --- | --- |
| **J20** Drawing the game (built) | Discs of 4.7 feet overlap in 64% of frames. Skaters leaving look like extra players in 18%. Defensemen show their back to the puck | Smaller discs, bodies that face the puck, benches, a word for saves, blocks and whistles. `node scripts/motionlab.mjs` measures movement | **Done.** Discs overlap in 52% of frames, defensemen have their back to the puck in 7%. The rest is the engine's and goes to J22 |
| **J21** Live changes reach the ice (built) | A change applies where the engine is, up to 60 seconds ahead of the viewer, and in the highlight modes further | A change applies from the moment the user is watching, in every mode and at every speed. Nothing already seen changes | **Done.** The past is the same after a command in every mode, and the coached game replays to the same digest. A change late in the third period takes about 0.3 seconds |
| **J22** Movement and tactics (built) | Skaters turn back in 12% of two-second windows, and three of a club are within 9 feet in 15% of frames. A 2-1-2 forecheck changes nothing measurable | Positions that hold, room between teammates, and a real effect and cost for every tactic. New engine numbers | **Done.** 7.8% bunched, every tactic measurable, league totals inside their ranges. Turning back stays at 12%: 6% left the slot open, so the goal is now under 2% without a reason |
| **J23** The game screen (built) | The rink shares the page with tables of names | The rink first, quick changes beside it, and what the numbers show since a change | **Done.** Fits from 1024×768 to 1920×1080 without scrolling the page. Every quick change is a command the engine models, and a game coached with them replays to the same digest |

### Stage E and later

| Session | Now | Build | Done when |
| --- | --- | --- | --- |
| **M24** More players | 760 rated players. The asset folder names 749 more in the AHL and 686 in the ECHL | Estimated ratings from league, age and role, marked as estimates. They replace the 12 invented reserves of each club | 32 AHL rosters of real names. League strength within 0.3. Opening a career takes no longer than now |
| **M25** AHL | 36 games, nameless tryouts, no injuries, no lines | Names, page, lines, leaders and playoffs. [32 clubs and 72 games](https://theahl.com/news/ahl-unveils-2025-26-schedule) | You can set your affiliate's lines and follow it to its playoffs |
| **M13** Long careers | A season takes 15 s instead of 9 after five seasons with 32 clubs | Find what slows a career. Move old statistics out of the main record | Season 20 takes at most 1.3 times season 1 |
| **M9** Abilities on the ice | No measurement | Measure all 16 | Each does what its text says, and one player changes a game by less than 0.1 goals |
| **M10** CPU coaches | Systems are drawn once and never change | Choose systems by roster. Change after a losing streak or a new coach | Clubs with fitted systems gain points against the same clubs without |
| **M14** Leagues abroad, **M15** moving there | Junior and college only | Pro leagues with players who leave and come back | Decided when Stage E is done |

### Joint checks

At the end of each stage, each of us plays the newest beta by hand: Michael a whole season with real lineups, jsim19 one with invented players and an older career. The first test found 17 faults that no measurement had shown. Write what you find as issues. A bug found here comes before the next session.

## Whose files

Only the owner changes a file. If you need something in a file of the other one, leave it out of the session and write it down as a session for them.

| Owner | Files in `src/renderer` |
| --- | --- |
| Michael | `engine/`, `sim/engine/`, `sim/match/`, and in `sim/franchise`: `art`, `localRatings`, `create`, `lines`, `clubs`, `market`, `negotiate`, `restricted`, `lift`, `office`, `world` |
| jsim19 | In `sim/franchise`: `abilities`, `growth`, `form`, `morale`, `condition`, `scouting`, `totals`, `subjects`, `agenda`, `staff`, `draftClass`, `scenarios`, `eras`. The pages Home, Scouting, Draft, Staff, Inbox, Calendar |
| Both, small changes only | `season`, `scale`, `types`, `core`, `storage`, `upgrade`, `sim.css`. Add lines, do not rearrange |

In `scale.mts` jsim19 owns `growth`, `draft`, `classMix`, `prospect` and `gifts`. Michael owns the rest. The draft class itself is made in `create.mts`. In J6 and J9 jsim19 may change `makeClass` there.

## How a session works

1. **Start.** Fetch, and branch from the newest `main`: `<you>/<session>-<topic>`, such as `jsim19/J2-abilities`.
2. **Look.** Before changing anything, measure how it is now and write the numbers in the pull request. If nothing is wrong, say so and close the session.
3. **Fix that one thing.** Add a test that fails without the change.
4. **Check what it touches.** See the table below.
5. **Write it down.** Add one new file to `changes/`, as its [README](../changes/README.md) says. Do not edit `CHANGELOG.md` or the version. In this plan change only your own session, and add what you found, as described below.
6. **Check for release.** Commit, then run `node scripts/release-check.mjs`. Fix every FAIL.
7. **Open the pull request**, titled `J2: Ability assignment`. When its checks are green, whoever is promoting the change merges it. No review by Michael is needed. A change to a file of the other one needs their yes first.
8. **Publish**: `gh workflow run release.yml -f level=beta`. Then start the next session.

| If you changed | Also check |
| --- | --- |
| Attributes or overall | `node scripts/tunelab.mjs` with goals, lines from `scripts/leaguelab.mjs`, salaries, abilities |
| Development or ceilings | `node scripts/supplylab.mjs`, `scripts/starlab.mjs`, then `scripts/leaguelab.mjs` for 30 seasons |
| Abilities | Pay and trade value, which read them, and the player page |
| Plays or the engine | `node scripts/effects.mjs`, `scripts/tunelab.mjs`, and watch a game. Freeze the released version first |
| Trades, contracts or clubs | `node scripts/clublab.mjs`, `scripts/careerlab.mjs` |
| What a career stores | `upgrade.mts`, export and import, and a career of the last release |
| A page | `npm run smoke`, and look at it at 1024 pixels |

### Going on, and adding what you find

An agent does not stop after one session. When a session is merged and published, it fetches `main` and takes the next one from its list. Each session keeps its own branch and pull request, so a fault can be traced and undone.

**What you find on the way goes into this plan**, not into the session you are in:

1. Add a row to the table "Found while working", in the pull request of the running session. Say what is wrong now, with a number or the steps to see it, and when it is done. Do not add guesses or wishes without a reason.
2. Give it the next free number: **J** if it is in jsim19's files, **M** if it is in Michael's. Look at `main` and the open pull requests first, so no number is used twice.
3. Put it in order. A crash, a lost career or a wrong rule comes before the next planned session. Everything else comes after the current stage.
4. If the running session caused it, fix it there and add no row.

**Stop and ask** when a session needs a file of the other one, a choice between two ways to play that the plan does not settle, or when the same check fails three times. Write the question in the pull request, and go on with the next session that does not depend on it. Stop for good when no such session is left.

### Found while working

| Session | Now | Build | Done when | Found in |
| --- | --- | --- | --- | --- |
| **M52** Best defensemen play forward (built by jsim19, agreed with Michael) | `autoLines` in `lines.mts` fills forward spots first and lets a defenseman take one at 14 points less. In a new career with the December rosters (Buffalo), Rasmus Dahlin (94), Zach Werenski (96) and Quinn Hughes (96) are the fourth-line right wing. Dahlin had 15 minutes a game and asked for a trade | A defenseman plays forward only when too few forwards can play | No healthy defenseman is at forward at any of the 32 clubs while 12 forwards can play. Scoring stays in its range | J36 |
| **M53** Staff budget in the owner's message | After the first season the message said the staff budget is now $6.60M and the Owner page said $7.30M, because the new cap comes after the review | Write the message after the cap has moved, or leave the amount out | The message and the page name the same amount | J36 |
| **M54** The same player traded again within weeks | Bowen Byram (87) went from Chicago to Montreal on December 19 and to Los Angeles on January 10 | Clubs keep a player they just traded for, unless something changed | No player is traded twice by clubs of the computer within 60 days in three seasons | J36 |
| **J36** Season play test (built) | A full season by hand on the main branch after beta 35: the assistant called up a player against the plan, who then sat out ten games in a row. Messages named the wrong page or not what was missing. Real players were called undrafted | Fix what is in jsim19's files and add the rest as M53 and M54. M52 was built here too | Replayed from November, the planned player stays with the affiliate all season and the calendar never stops | J36 |
| **J35** Player height and weight (built) | No view shows a player's height or weight, and no data has it | Show size on profiles, cards and prospect comparisons, with roster file support | Known measurements round trip and missing sizes are stable without using the career's random numbers. | J35 |
| **M49** CPU roster limit (built) | On beta.25 and M35, `node scripts/careerlab.mjs 1 1 --games=84` reports rid over the roster limit in 2026 | Trace the last addition and the roster cut. Check waiver timing and cap compliance. | All clubs legal at the applicable deadline and opening night for three seeds over three years. Explain summer exceptions in the lab. | M35 |
| **M51** Opening pick ownership | Opening NHL rosters begin with all clubs holding their original picks, including the 2030 first in the [Rangers announcement](https://www.nhl.com/rangers/news/topic/press-releases/rangers-acquire-marcus-pettersson-in-exchange-for-2030-conditional-first-round-draft-pick) | Audit the 32 clubs on one date. Model known traded picks and conditional obligations once. Mark unsupported conditions and source gaps. | Every imported change has a dated source, a single owner and no second use of promised assets. No changes to prior careers. | M44 |
| **M50** True return days (built) | `lines.mts` names the exact day in "is hurt until", and cap relief in `market.mts` ends on a day that follows from it | Say the window of `backText` instead, and decide what a club may read from its cap relief | No text gives away `p.injury.until` | J34 |
| **M42** Position filters (built) | Roster sorting forced a manual count. Free agents grouped both wings. | Filter and count by either listed position across rosters and the trade market | Both wings, each wing and either side of defence work separately. Switching filters keeps selected assets. | Michael's play test |
| **M32** Rosters, trades and saving (built) | Generated affiliates, random opening plans, large trade blocks, changing cards and no manual save | Dated opening rosters, club preferences, shorter blocks, stable selection and Save | [Checks and sources](validation/M32.md). All affiliates can dress a team. A 16-asset proposal fits. Save survives reload | Michael's play test |
| **M33** Opening cap differences | Five clubs need cap adjustments in the December snapshot | Model the opening reserve and retained charges from verified records and compare payroll club by club | Explain every difference without changing a published player cap hit | M32 |
| **M29** Publish storage (built) | Run 52090136848 stopped after both smoke tests because each run archived 3.3 GB in Actions for 90 days | Verify the installer and ZIP checksums on every run. Keep an extra Actions copy only on request for one day | Dry run and publication succeed without extra Actions storage. All three release files are present | Upgrade check #78 |
| **M30** Full window (built) | Pages scrolled, and many had large empty areas | Every page fits the window and only boxes scroll. Fill the space, show photos, logos and flags, and give each tab one purpose | The smoke test opens every page and none is taller than the window. Looked at from 1024×768 to 2560×1440 | M27 |
| **M31** Actions budget | GitHub stopped main run 52162624085 before the test job could start. No checks ran | Review the Windows runner minutes for CI and Publish and remove duplicate work while keeping the release checks | A pull request, main CI and both Publish runs finish within the available budget, including upgrade and package checks | M11 |
| **M28** Hockey wording in Michael's files | Four texts say "match", "level" or "defenders": two in `liveEngine`, one each in `create` and `lines`. J23 changed the two in `MatchCentre`. The mode list still shows "Full match" | Change the texts, and give "Full match" another name on the page. The saved value stays | The list `waiting` in `tests/js/shownTexts.test.cjs` is empty | J18 |

## Publishing, and being ahead or behind

Whoever promotes a change pushes, merges and publishes it, Michael or jsim19. Nobody waits for a review. The checks have to be green. This holds for betas and final versions. Tell the other one before a final version. The job tests `main` as it is at that moment, gives it the next number, builds it, plays the built game and only then publishes. If two are started together, the second waits and then counts and tests again.

`scripts/release-check.mjs` looks at:

| Check | Stops a release | What it prevents |
| --- | --- | --- |
| Your branch has everything on `main` | Yes | You were behind and would lose the other's work |
| There is a change note since the last release | Yes | An empty release |
| Asset inventory before and after packaging | Yes | An incomplete installer or portable ZIP |
| Types, tests, build and smoke test | Yes | A broken game |
| Careers of the last three releases open and play on | Yes | Lost careers |
| The engine plays as released, or has a new number with the old one kept | Yes | Recorded games that no longer replay |
| Your work together with each other open pull request | Warning | You are ahead and will break the other's unfinished work |

A warning names the pull request and the files or tests. Tell the other one. They merge `main` into their branch and solve it there.

- **Behind?** `git fetch`, then `git merge origin/main` on your branch, and run the check again.
- **Ahead?** Go on with your next session. Nothing has to be held back.
- **A bad beta?** Do not delete it. Fix it in a new session and publish the next number.

GitHub cannot enforce this in a free private repository. Nothing stops a merge with red checks except us.

Every Windows build includes the verified Chayka Assets folder. Run `npm run assets` after `npm ci` in a fresh development checkout. See [asset setup](ASSETS.md#your-own-pictures).

**Never commit** credentials or personal paths.

## Prompt for Michael, in Codex

```text
You are working with Michael on Project Chayka, a hockey management game.
Do one focused session.

Read AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md and docs/TEAM_PLAN.md on the
newest main. Take the first unbuilt Michael session in the hockey operations roadmap without a pull request. Read the
skill in .claude/skills for its area.

Follow "How a session works" in docs/TEAM_PLAN.md, step by step. Look at one
thing only. Measure before and after with the same seeds. Change only
Michael's files. Say what you could not test.

If the smoke test cannot start inside the sandbox, run it outside, or leave it
to the pull request's checks and say so. Do not call it passed.

Run node scripts/release-check.mjs before the pull request. When the checks are
green, merge it and publish the beta. No further review is needed.
Add files to Git by name, never with "git add -A".
```

## Prompt for jsim19, in Codex or Claude Code

```text
You are working with jsim19 on Project Chayka, a hockey management game.
Keep working through the J sessions, one after the other, until you have to
stop.

Read AGENTS.md, CLAUDE.md, DEVELOPMENT_STATUS.md, docs/TEAM_PLAN.md,
docs/REALISM_PLAN.md and docs/HOCKEY_TERMS.md on the newest main.

For each session:
1. Fetch, and branch from the newest main. Take the first J session that has
   no pull request yet. J rows in "Found while working" count too, in the
   order the plan gives. Read the skill in .claude/skills for its area.
2. Follow "How a session works" in docs/TEAM_PLAN.md, step by step. Look at
   one thing only. Measure before and after with the same seeds. Change only
   jsim19's files. Say what you could not test.
3. Add everything else you find to the plan, as "Going on, and adding what
   you find" says. Do not fix it in this session.
4. Run node scripts/release-check.mjs, then open the pull request. When its
   checks are green, merge it and publish the beta. No further review is
   needed.
5. Tell jsim19 in a few lines what changed, what you added to the plan and
   what comes next. Then start the next session without asking.

Never wait for Michael. If a session needs Michael's answer, write the question
in its pull request and take the next one that does not depend on it.
Do not publish a final version unless jsim19 asks for it.
Add files to Git by name, never with "git add -A".

If Codex and Claude Code run at the same time, give each its own clone and its
own session. Look at the open pull requests first, so both do not take the same.
```
