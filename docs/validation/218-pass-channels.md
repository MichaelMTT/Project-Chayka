# Passing and progressed rosters in 0.25 (#218)

**Keep the engine unchanged.** The reception bonus reliably increased completed passes. None of the three familiarity effects reliably increased shots in this independent sample. The [larger season comparison](218-shot-spells.md) remains the better evidence of excess volume. A 32-game mean inside the shot band does not resolve it.

## Controlled comparisons

[All results](218-pass-channels.csv) use actual progressed sheets minus a matched control. For each channel alone, restore zero-games familiarity (36) only while evaluating that term in the current engine. Retain leadership, other channels, lines, players, fatigue, goalies, tactics, venue and match seed. Assert zero chemistry during special teams and three-on-three. Play each arm through the final whistle. Once a decision changes, subsequent random draws can diverge. Effects need not add up.

| Channel | Completion change, percentage points (95% interval) | Shots/game change (95% interval) |
| --- | ---: | ---: |
| Outlet ranking noise | −0.04 (−1.28 to 1.20) | −3.72 (−10.70 to 3.26) |
| Delivery accuracy | +0.10 (−1.09 to 1.28) | −4.38 (−9.84 to 1.09) |
| Intended receiver control | +2.19 (1.39 to 3.00) | −0.13 (−5.24 to 4.99) |

Delivery reduced mean endpoint error by 0.139 feet (0.117–0.161) relative to the projected lead point, including board clipping. Outlet ranking changed the crowded-lane share by −0.08 points (−1.10 to +0.94). Crowded means a defender within 2.2 feet of the lane to the current target using freedom(), a proxy for the projected passing lane.

Reception added 37.31 completions/game (5.89 to 68.74), 1.31 attempts per 100 five-on-five spells (−0.74 to +3.37) and 0.10 seconds/spell (−0.04 to +0.25). Immediate attempts rose by 0.97 (−5.44 to +7.38). The immediate release rate changed by −0.32 points (−2.18 to +1.53). No measured baseline passing or puck rating changed for the same dressed player against opening records. Every player matched. The attributes control therefore reuses the identical setup result. Lineup membership, energy and effective skill can still vary between dates.

## Opening versus progressed

The same fixtures with opening sheets versus actual week 12 sheets gave 74.97% → 77.42% completed passes, 193.88 → 213.81 quick-shot decisions and 67.97 → 75.66 slot decisions per game. A decision here is a non-free pass entering quick() with attack x between 45 and 86 feet, before angle and distance checks. Slot adds x above 66 and absolute y below 14. The shot share of decisions went from 28.26% to 27.11%, with xG per immediate attempt .0678 → .0675. The immediate release rate on progressed sheets was 30.93% with a defender inside 8.5 feet versus 23.95% otherwise. Distance, angle and cross-ice feeds differ across groups.

Attempts moved 115.31 → 118.53, almost entirely immediate attempts (54.78 → 57.97), with other attempts 60.53 → 60.56. Shots went 57.19 → 57.97 (paired change +0.78, −3.16 to +4.72), slot shots 19.84 → 20.66, breakaway shots 4.66 → 4.13, goals 5.72 → 5.78, goalie saves 90.35% → 90.22%, PP 18.97% → 17.06% and PK 81.03% → 82.94%. Special teams are particularly noisy. Keep the project targets unchanged.

## Next experiment

[Hockey Canada](https://www.hockeycanada.ca/en-ca/news/seven-coaching-principles-vision-scanning-2024-ncw) emphasizes scanning and [USA Hockey](https://www.usahockey.com/news_article/show/1224967) describes receiving in an open passing window. Neither supplies an empirical coefficient. Sample identical intended-receiver contacts at the threshold where familiarity flips the catch. Replay both outcomes from the same pre-contact state for five live seconds or until loss of possession. Measure repeat catch rolls on the same flight, outlet retention, slot releases and xG. Match pressure, speed, angle and cross-ice movement. A failed first roll can still lead to a catch on the next tick. This short comparison can distinguish a genuine extra possession from a slightly earlier catch without full-game divergence.

## Reproduction

Base 1ad66289809669a60a88e1332fabf7b80c365ba7 on combined 5e675bd1cad210c9c60df1204533eec54ff4c184. Node 24, one worker. Seeds 4501–4504 generated and 5501–5504 supplied, first four fixtures of the next game day after 12 quick weeks each. All 32 completed. Use only the four named roster CSVs. Keep rows local.

```powershell
node scripts/pass-checks-218.mjs
node scripts/shot-spells-218.mjs "Chayka Assets/data" --channels --verify > pass.jsonl
foreach ($arm in "opening","selection","accuracy","reception","attributes") {
  node scripts/shot-spells-summary-218.mjs pass.jsonl $arm
}
```

The CSV stacks these summaries with the arm in column one. Control and progressed are pooled rates. Differences and intervals follow the earlier season-weighted method with four calendars per source and t(3). The comparisons share controls, supplied rosters and many outcomes. Intervals are exploratory and unadjusted. Fixed-state checks isolate ranking, endpoint error, intended and incidental reception, ratings and special teams. The first verification attempt counted the extra reference run in observer totals and stopped before saving any fixture. Restoring all original methods for the reference run gave an exact full-report match and identical repeated measurements on 2026-39-ash-ced.
