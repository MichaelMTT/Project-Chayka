# Historical scenarios

**Not built.** Planned for 0.6: start in another era, with its number of clubs, schedule, points, overtime, roster and contract rules.

What exists already: a career can start in any year, with 8 to 32 clubs, its own cap and draft length, and a roster file of the user's. The engine always plays today's rules.

Data must come from the user or an open licence. Missing statistics are left out or marked as low confidence, never invented.

## Draft for J12: scenarios that do not need M16

**A proposal, not built.** M16 gives other eras their own points, overtime and schedule. Until then a scenario can only use what a career can already do: which club you get, how it starts, how many clubs and games there are, and a goal with a deadline. These run on today's rules and do not claim to be history.

### Proposed for the first session

| Scenario | How it starts | Goal |
| --- | --- | --- |
| From the bottom | You get the weakest club in the league | Make the playoffs within three seasons |
| One last run | You get the oldest of the eight best clubs. Its first-round picks for three years belong to others | Win the title within two seasons |
| Eight clubs | A league of 8, 4 in the playoffs. You get a club from the middle | Win the title within three seasons |

### What was measured

Invented players, seeds 1 to 8, on the score-only stand-in and without affiliate games. Nobody managed the club: the assistant only filled the roster and drafted. So this shows what happens if the user does nothing, not how hard a scenario is to play.

| Tried | Seasons | Playoffs at least once | Title at least once | Judgement |
| --- | --- | --- | --- | --- |
| From the bottom | 2 | 1 of 8 | 0 of 8 | Good. The third season was not measured |
| One last run | 2 | 8 of 8 | 1 of 8 | Good with the title as goal, useless with the playoffs |
| Eight clubs | 3 | 6 of 8 | 1 of 8 | Good with the title as goal |
| Against the cap: 99% of it spent | 2 | 8 of 8 | 0 of 8 | Left out. A full payroll alone did not hurt the club |
| Half a season: 48 games | 1 | 6 of 8 | 0 of 8 | Left out. It is a setting, not a task |
| Impatient owner: trust 25, little money | 2 | 4 of 8 | 0 of 8 | Left out. See below |

Eight careers each is enough to drop an idea, not to set a difficulty.

With the shared NHL rosters the clubs lie closer together: the best 20 players average 82.3 at the weakest club and 85.7 at the strongest, against about 80 and 85.5 for invented ones. The same club is the weakest with every seed tried. No scenario has been played with these rosters yet.

### A finding for Michael (`office.mts`)

An owner's trust rises even when a club gets worse, because the place asked for follows the club down. One unmanaged club finished 24th and then 32nd of 32 while trust went from 62 to 92. In the owner trial trust went from 25 to between 43 and 83 in two seasons, although only one of the eight clubs made the playoffs in the second. An owner scenario needs this looked at first.

### How it could be built

- A new file `franchise/scenarios.mts` (jsim19) makes the career with `createLeague`, then changes that career. `create`, `office` and `market` stay as they are.
- The career gets one optional field with the scenario, its deadline and the result. Careers without it are not affected. Whether `checkLeague`, export and import keep the field has to be tested.
- The goal is judged once a year after the final, beside the owner's review in `season.mts`. That is a small added line in a shared file.
- "New career" offers "Own rules" or a scenario. Home shows the goal and the seasons left. After the deadline the career goes on.

### Done when

- The same seed gives the same start, and a career without a scenario is the same as before.
- Each goal can be met and missed in a test, and is judged exactly once.
- An unmanaged club meets a goal in at most 2 of 16 careers, with invented and with NHL rosters.
- A career of the last release opens and plays on.

### Waits for M16

Everything that names a real season or era: points, ties, overtime, schedule length by year, roster and contract rules.
