# First contact and second chances in 0.25 (#218)

**Stop the reception investigation here.** First control creates real chances. A second catch on the same flight often recovers a miss. The difference in retries between roster stages is too uncertain to establish excess attempts from that mechanism. Leave the engine unchanged.

## What happened

Across 16 matched fixtures (32 games) we observed 3,074 eligible first contacts on opening sheets and 3,224 on progressed sheets. We replayed all 289 contacts where the same random draw would miss at unit familiarity 36 and succeed at 64. The two outcomes differ only at this first decision. The receiver can roll again if still within four feet of the moving puck on a later tick. A defender may intervene first.

| Five-second window | Opening | Week 12 |
| --- | ---: | ---: |
| Contacts at the threshold | 141 | 148 |
| Contested subset | 58 | 63 |
| Miss followed by another intended roll | 53 | 60 |
| Miss then intended catch on same flight | 38 | 47 |
| Maximum additional rolls | 1 | 2 |
| Attempts after miss → catch at first contact | 30 → 83 | 44 → 83 |
| Shots on goal after miss → catch at first contact | 13 → 38 | 17 → 47 |

Week 12 first control added 0.58 held seconds (approximate 95% interval 0.23 to 0.93), 25.76 attempts (5.31 to 46.21) and 19.73 shots (4.79 to 34.66) per 100 threshold contacts, with seconds measured per contact. In traffic, 17 of 63 misses were recaught and first control added 21.64 shots per 100 (6.51 to 36.77). The change across roster stages in contested retry rate was +0.13 percentage points (−33.57 to +33.83). The corresponding change in shots gained from first control was +10.40 per 100 (−8.81 to +29.61).

The upper familiarity extreme is a diagnostic. Actual progressed units converted 119 of the 148 thresholds on the first roll. Against a reset to 36 at only that roll, the gain was 16.80 attempts (1.09 to 32.51) and 14.30 shots per 100 threshold contacts (−1.76 to 30.35). On the 47 progressed contacts where a miss was later recovered on that flight, the miss branches generated 16 shots and immediate catches 13. This subset is selected by a subsequent outcome. It cannot measure the causal effect of removing retries. Windows can overlap and each fork returns to the original timeline. Do not sum these effects into full-game predictions.

The independent 32-fixture pass experiment at 56c2f3b found a +2.19 point completion effect from receiver familiarity but a −0.13 shots/game estimate (−5.24 to +4.99). The earlier 1,717 pairs at 9297692 produced 60.416 → 60.172 shots and 6.436 → 6.436 goals in 0.25 → held 0.26. Both exceeded the 54–58 and 5.9–6.2 bands. Those season results remain unresolved. The held engine was not run here. No evidence warrants suppressing second chances or solo rushes. The separate man-to-man assignment question remains open.

## Method and controls

Base 93b0e2d8c1672f986ac93798afa01862c09eeaa2. Node 24, one worker. Generated seeds 4601–4604 and supplied 5601–5604. First two fixtures on the next date after 12 quick weeks. Use the same teams, date and match seed with opening and progressed sheets. Read only the four roster CSVs. Keep per-contact data local.

```powershell
node scripts/contact-218.mjs "Chayka Assets/data" > contacts.jsonl
node scripts/contact-summary-218.mjs contacts.jsonl > contacts.csv
```

Five skaters each, both goalies, no special units, non-free passes. First intended receiver roll at attack x strictly between 45 and 86 feet. Contested means nearest standing defender within 8.5 feet. Replay from the seed, verify every draw, fork the pre-tick object graph and provide separate random cursors. Assert matching contact tick, player, position, speed, proximity, threshold and draw. Preserve leadership and all subsequent chemistry. The branch matching actual control must reproduce the original state, puck and draw index at its endpoint. Full replay state and draw count must match. All passed.

Stop at 50 ticks including contact, opposing control, whistle or period boundary. Count releases by the original team and their assigned outcomes, including shots still in flight at cutoff. Slot uses attack x 66–88 feet and absolute y below 14. Held time counts end-of-tick possession. Branches can consume different draws after contact.

[Results](218-contacts.csv) include pooled rates and equal-weight calendar means. Intervals combine four calendar means per roster source with half weight per source and t(3) = 3.182. Changes pair calendars. Outcome deltas are catch minus miss per 100 contacts except held seconds per contact. Actual deltas compare native first control with a miss. Recaught shot and attempt totals are raw counts in pooled columns. Source rosters are shared and intervals are exploratory.
