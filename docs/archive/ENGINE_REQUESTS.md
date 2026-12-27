# Requests for Codex (engine 0.2.0, closed)

> Engine 0.3.0 and later work: read [JSIM_HANDOFF.md](JSIM_HANDOFF.md) first. The text below predates it.

For engine 0.2.0. Figures come from 60 games on generated rosters, both clubs combined. The usual levels are rough reminders, not measured targets.

## Needed

| # | Request | Why |
| --- | --- | --- |
| 1 | Report injuries in `MatchReport.injuries` | Always empty, so injuries, relief and trainers do nothing in a career |
| 2 | Fewer takeaways and giveaways | 384 of each per game. Around 10 to 20 is usual |
| 3 | Fewer hits | 151 per game. Around 40 to 50 is usual. Some players pass 200 in 14 games |
| 4 | Rate importance by interest | Every takeaway and entry has importance 1, so Comprehensive highlights show nearly the whole game |
| 5 | Second assists | At most one assist is sent, so leading scorers have more goals than assists |
| 6 | Centres take faceoffs | Wingers and defenders take many draws |

## Useful

| # | Request | Why |
| --- | --- | --- |
| 7 | Infraction names | Every penalty is "Minor" |
| 8 | More varied shot locations | Many shots start on one line in front of the net, visible on the shot map and heatmap |
| 9 | `shotType` on shots | Shot map details have a place for it |
| 10 | Frames for the shootout | Only events arrive, so there is nothing to watch |
| 11 | Put the finished period in the state sent at a period end | The next period already shows 0 at the intermission |
| 12 | Coach and staff ratings in the setup (contract 2) | Staff affect development, injuries and scouting, but not games |
| 13 | Major penalties and long suspensions | The franchise has no source for them |

## Before any claim of realism

Validation of scoring, special teams, overtime and player distributions is Codex's. The interface makes no claim about it.
