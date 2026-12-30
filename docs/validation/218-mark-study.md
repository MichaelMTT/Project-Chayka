# When a second checker leaves a man free (#218)

**Decision: keep 0.25 unchanged.** Releasing the helper improves some slot outcomes but costs board support and introduces extra target changes. Neither intervention established a reliable handoff. This is evidence for a defensive trade-off, insufficient for a 0.27 engine.

## Mechanism

In live.mts think(), deep board pressure can take two skaters out of the marking loop. The defender assigned to the carrier inherits the first checker's opponent. When that defender is the second checker, the first checker's opponent is left over. Otherwise the helper's original opponent is left over. With two on the carrier, three distinct marks remain for four attackers. Man-to-man sag replaces the nominal defendSpot coordinates before steering, smoothing and spreading. This explains why the earlier held 0.26 probe reported all 217 changed base assignments overwritten. Changing the base spot alone cannot repair a man assignment.

[USA Hockey's D-Zone Build-Up](https://www.usahockey.com/news_article/show/703462) assigns pressure, support and net-front responsibility. [Hockey Canada on defending](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Downloads/2018/2018-19-developing-hockey-defencemen-e.pdf#page=22) emphasizes defensive-side positioning and deliberate choices about crossing or holding. Neither makes every unassigned player a defensive error or prescribes the thresholds here.

## Matched scenarios

On 93b0e2d8c1672f986ac93798afa01862c09eeaa2, generated league 911, schedule indices 0–31 and seeds 91101–91132. Both teams use default tactics with Man-to-man. Among 6,890 settled five-on-five two-checker decisions with both goalies and a held puck deep along the boards (defensive x below −60 ft, absolute y above 20), 634 lacked a nominal net-front or middle target. The unassigned attacker was standing in the slot in 789 decisions and physically open in 316. Only 119 of those 316 coincided with a missing nominal target. Decisions can repeat within a possession.

Seed 91101 tick 5160 reproduces a missing nominal spot with no unassigned slot attacker. At tick 6909 the nominal shape is complete but attacker p328 is open. The first checker p128 presses p323. Returning helper p112 to p328 produces a distinct fifth matchup.

Replay the first open decision followed by further open decisions more than 15 ticks after the last selected start. Fork each pre-decision graph with identical random cursors. Compare native man, returning the second checker to marking only while the unassigned slot attacker is open (hold), doing so while the same unassigned attacker remains in the slot regardless of separation (stay), and switching just the defending team to Zone. Stay is a short diagnostic with knowledge of the original threat. All three alternative arms start from man positioning. The test uses a process-local module hook. No production or archive file is rewritten.

At all 205 starts, both marking interventions preserve the first checker's opponent and produce five unique matchups. The helper's final steering target is within 9 ft of the threat in 91 cases versus one on baseline. Zone never invokes the man adjustment. Forty-one starts have no surviving baseline frame. Follow at most 15 ticks while the original carrier retains control, both tracked skaters remain and play stays five aside. Compare only common frames across all four arms.

| Physical outcome in 717 matched frames | Man | Hold | Stay | Zone |
| --- | ---: | ---: | ---: | ---: |
| One or more within 9 ft of carrier | 71.97% | 72.38% | 72.38% | 71.97% |
| Two or more within 9 ft of carrier | 16.74% | 12.27% | 12.13% | 16.60% |
| Original threat within 9 ft of defender | 16.60% | 19.80% | 19.80% | 17.57% |
| Any open slot attacker | 72.94% | 69.74% | 69.74% | 72.94% |
| Defender within 10 ft of net-front reference | 54.81% | 58.02% | 58.02% | 59.27% |

[Paired intervals](218-mark-study.csv) use a ratio of sums and game-clustered linearized errors with t(31), exploratory across a single league. Hold changed open-slot frequency by −3.21 points (approximate 95% interval −6.17 to −0.25), double pressure by −4.46 (−7.15 to −1.78) and proximity to the original threat by +3.21 (−0.64 to +7.06). Slot means attacking x 66–88 ft and absolute y below 14, open means no defender inside 9 ft. Net front uses attacking (83,0). Proximity cannot establish successful stick checks or an unobstructed passing lane.

Across surviving arm-specific decision windows, individual opponent changes between successive eligible reads rose from 8 in 288 reads to 47 in 287 for hold and 40 in 287 for stay. This includes switches to and from puck pressure. Short windows, correlated frames, and selection on open threats limit inference. We did not measure full-possession outcomes or recalibrate scoring. The previously measured progressed-season excess remains unresolved. Any future handoff needs explicit ownership through rotations, adequate board support and evidence of stability before promotion.

## Reproduce with Node 24

```powershell
node scripts/mark-study-218.mjs > marks.jsonl
node scripts/mark-summary-218.mjs marks.jsonl > marks.csv
```

Keep play rows local. The baseline observer matched every random draw and final state of an untouched game in each fixture. A second run with the Zone control assertion produced an identical summary CSV.
