# Game design

You are the general manager and head coach of one club. The league goes on without you: 31 other clubs trade, sign, draft and develop.

**The NHL decides.** When a rule or a number is open, the one closer to the NHL wins. A number without an NHL source is marked as our own choice.

## Principles, and how to check them

| Principle | Holds when | Broken today |
| --- | --- | --- |
| **Same rules for everyone** | Every rule in `franchise/` runs for a CPU club and for the user | CPU clubs send players down without waivers. Only the user's goalie never rests. The salary floor binds only CPU clubs |
| **Say why** | Every refusal names the rule and what would fix it. Prices, morale and values list their parts | The assistant moves players without a reason |
| **Hide what a general manager could not know** | A prospect's true rating is in no page, tooltip or sort order | Kept for draft prospects. The exact potential of every signed player is shown on the player page and in Roster. Session J14 |
| **Estimates say so** | Scouting, values and preview results are marked as estimates | – |
| **Nothing is lost** | Every change saves. A copy is made each month | – |
| **Watched and simulated games are the same** | The same seed and orders give the same report | – |
| **Decisions, not chores** | A message or conversation opens only if an answer changes something | Contract talks have one best answer. See [REALISM_PLAN](REALISM_PLAN.md#contract-negotiations) |
| **Every career is its own story** | Two seeds give different stars, and the game remembers what happened | All real players start the same in every career |

## A season

| When | What you decide |
| --- | --- |
| September 20, training camp | Who makes the roster, lines, systems, owner's goals |
| October 7, opening night | Lines, matchups, goalie, who is a healthy scratch |
| Winter | Call-ups, waivers, scouting for the draft, extensions |
| March 6, trade deadline | Buy or sell |
| From April 18, playoffs | Best-of-seven rounds |
| June 26, entry draft | Seven rounds |
| July 1, free agency | Contracts, offer sheets, arbitration, buyouts |

Any game can be watched and coached from the bench, or simulated.

## Pages today

Home, Inbox, Social (posts about the league by parody accounts), Calendar, Roster (players, development, injuries), Coaching (lines, ice time, tactics, instructions, captains), Contracts (payroll, extensions, restricted, unsigned picks, agents, league caps), Trades, Free agents (available, everyone, offer sheets, waivers), Draft (the class and scouts before it, the draft room during it), League (standings, playoffs, awards, clubs, other leagues, history), Statistics, Front office ([owner, finances](FINANCES.md) and staff), Settings. The list is `ui/pages.mts`.

The NHL/AHL switch changes Home, Calendar, Roster, Coaching, League and Statistics. Each club keeps its own lines, results, playoff bracket and player statistics. The affiliate follows its parent’s tactics until you set its own. Contracts and trades cover the whole organization.

What players of other games like and dislike is in [PLAYER_FEEDBACK](PLAYER_FEEDBACK.md), and the words we use in [HOCKEY_TERMS](HOCKEY_TERMS.md).
