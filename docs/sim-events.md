# Sim events in NHL 27

> Reference about EA's NHL 27. Chayka reads none of it. Our own calendar is in [LEAGUE_RULES](LEAGUE_RULES.md).

What happens on which day of a franchise year, what it changes in the save and what Blue Line's own engine can take over.

Recorded December 24, 2026 by jsim19. An isolated copy of the game simulated April 10 to November 2, 2027 on a disposable Anaheim career, and the save was compared before and after each event. January to April and September 2026 come from earlier saves. This is one career and one run. Counts will differ in another career. The career had been moved forward by Blue Line between game-run days.

## The calendar is in the save

Table `bMUH` holds the year's events: `ZpXz` is the event type, `ZBjI` the league, `ZPUX` and `vHhZ` the dates. **The dates change every season**, so an engine has to read them from the table.

| Event | Type | 2026-27 | 2027-28 | How the type was named |
|---|---|---|---|---|
| Salary cap warning | 30 | Sep 24 | Sep 29 | Prompt on that date |
| Waiver notice | 32 | Sep 25 | Sep 30 | Prompt on that date |
| Cap enforced | 18, 24, 36 | Sep 27 | Oct 2 | Date in the prompt. Which type does what is unknown |
| Mid-season growth, draft class report | 46 | Jan 1 | Jan 1 | Prompt and rating changes |
| Unknown | 21 | Feb 27 | Mar 5 | |
| Trade deadline | 20, 22 | Mar 1 | Mar 7 | Game calendar |
| NHL regular season ends | 14, 43 | Apr 11 | Apr 17 | Prompt |
| AHL regular season ends | 14, 43 | Apr 12 | Apr 12 | Prompt |
| Playoffs end | 19 | May 31 | not set yet | Date moved with the playoffs |
| New salary cap | 27, 34 | Jun 1 | not set yet | Day after the playoffs. Prompt |
| Draft lottery | 8 | Jun 19 | Jun 19 | Prompt |
| Retirement | 7 | Jun 21 | Jun 21 | Game calendar |
| Draft interviews | 45, 51 | Jun 22 | Jun 22 | Game calendar |
| Entry draft | 9 | Jun 23 | Jun 23 | Game calendar |
| Contract year ends | 23 | Jun 24 | Jun 24 | Contract changes |
| Re-sign phase | 35 | Jun 25-30 | Jun 25-30 | Game calendar |
| Free agency opens | 5, 50 | Jul 1 | Jul 1 | Game calendar |
| Unknown | 33 | Sep 1 | Sep 1 | No clear change seen |
| Minimum roster warning | 31 | Sep 6 | Sep 6 | Prompt |
| Start of next season | 2, 3, 4, 25, 26, 38 | Sep 13, 2027 | Sep 13, 2028 | Franchise overview |

Types 28, 29, 39, 53 and 59 are not understood. Type 28 moved monthly in an earlier career but stayed on November 1 in this one. Type 29 moved from September 30 to November 30. Type 59 moved on the days ratings changed in January, March and April, but also on days when they did not.

Most events run while the game leaves the day. The trade deadline runs while it enters the day.

## What each event changes

| Event | Change in the save |
|---|---|
| Ordinary day | Results, records, stats, payroll, injuries, news, CPU roster moves, contract asks, a few ratings |
| Late September | The club field changed for 695 players and 57 got an origin club. Contracts and extensions signed, preseason records cleared |
| January 1 | Ratings (413 overalls), scouting table `hxCI` |
| February 27 to March 1 | Ratings (1,102 overalls), scouting, trades. The exact day of the growth is not known |
| April 11 | Ratings (204 overalls), 56 playoff games added, playoff flags on 64 clubs, daily payroll stops |
| Playoffs | 130 more games added round by round, 39 rows in `yLAI`, separate playoff records |
| Playoffs end | Ratings (946 overalls), height for 573 and weight for 1,778 players, minimum salary raised to $0.9M for about 3,700 players, new cap ($112.5M in this run) |
| Draft lottery | One column, `JbDs.oCey`, on 205 picks |
| Retirement | 109 rows in `JMxx`. The 109 player records are removed a day later. 80 of them were 35 or older. Some become coaches or scouts, and coaches retire |
| Entry draft | 224 players get round, pick, club, year and rights. `JbDs.XSWT` gets the player |
| June 24 to 25 | 1,468 contracts lose a year, 796 of them expire, 30 extensions start |
| Re-sign phase | 320 new contracts. 241 players get a rights holder and a date |
| July 1 | Unqualified players become free agents, 50-contract limit, used picks become a future year's picks |
| July 1 to August 31 | 21 signings on the first day, about 210 more by the end of August, few rating changes |
| September 13 | Ratings (2,350 overalls), potential (421 players), 178 new prospects born 2009-10, new schedule, all results and the daily game log cleared |

After September 13 the save has the small layout of a brand-new career. The game has to advance it once before Blue Line can, as with a new career today.

## Player growth

Ratings move in bulk five times a year: January 1, around March 1, the end of the season, the end of the playoffs and September 13. From September 13 to November 2 only 5 of 4,703 overalls changed.

Average change in overall, by age in the year of the save:

| Age | Jan 1 | Around Mar 1 | Season end | Playoffs end | Sep 13 |
|---|---|---|---|---|---|
| Under 20 | +0.15 | +0.34 | +0.04 | +0.12 | +0.66 |
| 20-22 | +0.22 | +0.65 | +0.13 | +0.33 | +1.59 |
| 23-25 | +0.21 | +0.36 | +0.05 | +0.48 | +1.33 |
| 26-29 | 0.00 | +0.01 | 0.00 | +0.08 | +0.24 |
| 30-33 | 0.00 | -0.01 | 0.00 | +0.08 | -0.12 |
| 34 and over | 0.00 | 0.00 | -0.02 | +0.10 | -0.17 |

Players under 26 improve, 26 to 29 mostly hold and 30 and over slip a little. Growth is not simply higher with higher potential. The game's formula for a single player is not known. Ice time, stats and coaching were not tested.

## Prompts that stop the sim

An engine needs an answer for each: injury or return with an illegal lineup, trade offer, waiver claim, cap and roster limits, expiring coaches and scouts, coach conversation at the season start (changes morale), scout calls, central scouting rankings (seen May 9, June 20 and October 18), end of a playoff round, qualifying offers, draft, captains.

Limits the game states: 50 contracts, at least 26 players and 3 goalies per organization, 18 skaters and 2 goalies dressed.

## What Blue Line can take over

Nothing here is built. Each line needs jsim19's OK, a verified field mapping and an in-game load, save and reload.

| Order | Event | Effort | Why this order |
|---|---|---|---|
| 1 | Growth on January 1 | Medium | The first event of the season that changes ratings. Skipping it may not be what broke later days, see the day counter below |
| 2 | Growth around March 1 and the trade deadline | Medium | Same code as 1. The deadline itself can simply close trades |
| 3 | Season end and playoffs | Medium | Needs the playoff games, series flags and playoff records |
| 4 | Draft lottery and entry draft | Easy | Few fields and all of them located |
| 5 | Contract year, minimum salary, new cap | Easy to medium | Terms and salaries are known fields. Where the cap itself is stored is not |
| 6 | Retirement | Medium | Removing player records changes the size of the save |
| 7 | Re-signing and free agency | Hard | Every club needs decisions. A simple version could use asking price, need and cap space |
| 8 | September 13 | Hard | New prospects, a new schedule and a different save layout |

CPU trades, waivers, morale, scouting and news can come later or be Blue Line's own versions. They do not decide whether a season can finish, as far as seen.

For a game that runs without NHL 27, steps 1 to 6 can use Blue Line's own rules. They only have to match the save format when the career goes back to NHL 27.

## The day counter

**Main suspect, not confirmed.** The save has a counter of days since September 16, 2026, the start of this career. It sits in the plain bytes after the last block of the payload:

| Offset after the last block | Holds |
|---|---|
| +2 (16 bits) | Seasons completed |
| +4 (16 bits) | Day of the season |
| +6 (16 bits) | Day of the career |

It matched the real date in every save the game wrote on a day it had run, from September 17, 2026 to November 2, 2027. It restarted at 0 for the season on September 13, 2027, while the career count went on to 362.

Blue Line's Advance day changes the date but not this counter. The career that crashes on February 15 still says 46, its last day run by the game, where the date needs 152. The career that works says 108, because the game ran January 1.

What the February 15 tests in the isolated game showed:

| Test | Result |
|---|---|
| Career that skipped January 1 | Crashed twice today, froze in an earlier test. The crashes were in unrelated places, which suggests damaged memory |
| Second skipped career with other results, other slot | Crashed |
| Career where the game ran January 1 | Advanced |
| Same skipped career, type 59 date corrected | Crashed |
| Working career, type 59 date set back | Advanced |
| Skipped career with working statistics or database | Crashed |
| Skipped career with working players, or blocks 1, 2 and 5 | Still simulating after 34 seconds, a working day takes under 15 |
| Skipped career with working scouting data (blocks 7 and 8) | Reached a scout prompt, day not seen to finish |
| Working career with the skipped career's statistics, game log, or blocks 1, 2 and 5 | Advanced |
| Working career with the skipped career's players, database or scouting data | Reached a trade offer without a crash, day not seen to finish |

So the calendar entry and unlucky game results are ruled out, and no other single part explains the crash. The working idea is that the game tries to catch up on every day the counter is behind, probably for scouting.

Still running when this was written: correcting only the counter in both crashing careers and in an April 10 career, and setting it back in the working one. If the counter is the cause, Advance day needs to write it too. That is a new save write and needs jsim19's OK.
## Not checked

- A second club or career, custom leagues, expansion and relocation
- Whether the game accepts any of these events when Blue Line writes them
- What types 21, 28, 29, 33, 39, 53 and 59 do
- Whether the day counter is the whole reason a long Blue Line career fails in the game
