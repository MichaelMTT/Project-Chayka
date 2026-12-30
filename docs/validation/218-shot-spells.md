# Where the extra shots come from in 0.25 (#218)

Keep 0.26 on hold. The next test should isolate pass reception from pass choice and accuracy. There is no evidence here for a universal shot cooldown, reducing solo drives or changing goalie ratings.

The earlier 1,717-fixture study (9297692289951ae8e6434433fd01eac4c60ddecb) measured 60.416 shots in 0.25 and 60.172 in 0.26, both with 6.436 goals. The paired shot difference interval was −1.161 to +0.673. The project bands remain 54–58 shots and 5.9–6.2 goals per game. This follow-up measures the common problem on the combined 0.25 tree only.

## Same fixture with opening and progressed sheets

[107 pairs in eight calendars](218-shot-spells.csv), 53 generated and 54 supplied. All eight calendars had more shots with progressed sheets. The separate [48-pair test](218-shot-chem.csv) below changes one input.

| Measure | Opening | Progressed | Paired change (approximate 95% interval) |
| --- | ---: | ---: | ---: |
| Spells/game | 211.33 | 210.33 | −0.99 (−6.23 to 4.24) |
| Seconds/spell | 5.17 | 5.34 | +0.17 (0.01 to 0.33) |
| 5v5 attempts/100 spells | 50.20 | 54.60 | +4.47 (2.31 to 6.63) |
| 5v5 attempts/minute of spell time | 6.00 | 6.26 | +0.27 (0.04 to 0.49) |
| Attempts/game | 114.33 | 121.70 | +7.43 (2.93 to 11.92) |
| Shots/game | 56.61 | 59.42 | +2.81 (0.32 to 5.29) |
| Shots/60 | 56.16 | 58.88 | +2.71 (0.21 to 5.21) |
| Goals/game | 5.89 | 6.39 | +0.49 (−0.81 to 1.80) |
| Expected goals/game | 5.99 | 6.45 | +0.47 (0.09 to 0.85) |

The average gap between attempts fell from 31.54 to 29.70 seconds, between shots from 63.17 to 60.43. Held time rose from 2.57 to 2.68 seconds per spell. First attempts came after 3.63 versus 3.79 seconds in spells with a release. More spells produced a shot attempt (96.72 → 102.07 first releases per game). Repeat releases rose 12.93 → 15.06. Unlinked attempts were 4.67 → 4.58.

First shots on goal rose 48.06 → 49.61 and repeat shots rose 6.10 → 7.60. The average retry took 5.08 → 5.01 seconds. Fast retry shots contributed only 1.36 → 1.84 and flagged rebound shots 0.96 → 1.47, with overlapping categories. Consecutive slot attempts rose 1.79 → 2.41. Progressed teams took 6.55 retries after saves, 5.95 after misses and 2.55 after blocks. They visibly regained control on 9.61 of 30.59 live in-spell saves after 1.68 seconds on average. Immediate putbacks can bypass this recovery measure.

The [NHL Coaches’ Association drill](https://nhlcoaches.com/wp-content/uploads/2024/02/NHLCA-Feature-Drill-March-1-2024.pdf) and [Jeff Blashill’s chance-quality discussion](https://www.nhl.com/news/jeff-blashill-gives-inside-look-at-in-depth-use-of-analytics-for-detro-328066778) support evaluating retrievals, tips and slot chances by location. Neither sets an acceptable retry rate. Slot shots rose 19.47 → 21.90 while breakaway shots fell 3.93 → 3.58. A fast second shot from the slot can be a good decision. The sample cannot label individual retries excessive.

At 5v5 attempts rose 92.09 → 99.37. Attempts increased both through traffic (33.93 → 37.59) and with clear lanes (80.40 → 84.11), under pressure (51.06 → 55.31) and with space (63.27 → 66.39). All three score states and five offence systems contributed. Balanced accounted for 104.68 → 111.63 attempts, Shoot more for 9.64 → 10.07. No other shooting preferences appeared. On-target share fell 49.51% → 48.83%, xG per attempt was .0524 → .0530, and saves were 89.81% → 89.58%. PP was 19.79% → 24.06% (PK 80.21% → 75.94%). The PP change interval spans −8.29 to +16.59 percentage points. Prefer the earlier larger sample for special teams.

## Controlled familiarity test

In 48 independent fixture pairs, mean unit familiarity rose from 36 to 59.23. Pass completion rose 74.94% → 78.15% (+3.22 points, 2.63 to 3.81). Completed passes rose by 72.63 per game (46.41 to 98.84). At 5v5 attempts per 100 spells rose 50.75 → 55.00 (+4.33, 0.05 to 8.60). Expected goals rose 6.02 → 6.64 (+0.62, 0.13 to 1.12). Shots rose 57.67 → 61.52 (+3.85, −3.69 to 11.40), goals 5.96 → 6.40 (+0.44, −0.62 to 1.49). The latter intervals allow substantial effects in both directions.

In src/renderer/engine/live.mts, chem affects pass selection noise, misplays and intended receiver control. Moving from 36 to 64 adds 5.04 percentage points to the intended reception threshold before saturation with other inputs fixed. The quick shot decision follows completed passes. Next measure completed passes into the slot and immediate releases per eligible pass with each mechanism isolated. Verify the offensive gain against an independent larger sample before choosing a versioned change.

## Reproduction

Run from 5e675bd1cad210c9c60df1204533eec54ff4c184 plus these diagnostics on Node 24. Pass only the directory containing clubs, coaches, players and ratings CSVs. Each invocation uses one headless process. Keep game rows local.

```powershell
node scripts/shot-spells-218.mjs "Chayka Assets/data" --verify > spells.jsonl
node scripts/shot-spells-summary-218.mjs spells.jsonl > spells.csv
node scripts/shot-spells-218.mjs "Chayka Assets/data" --chemistry > chemistry.jsonl
node scripts/shot-spells-summary-218.mjs chemistry.jsonl > chemistry.csv
```

- Opening versus progressed uses generated seeds 4301–4304 and supplied seeds 5301–5304. First unplayed fixture on odd zero-based weeks. Both sheets come from the same league and fixture, one from its opening snapshot and one after calendar progression. The quick engine advances the calendar only. These are weekly observations of first-season teams, not careers advanced entirely with the live engine. Fixture order may bias the club sample.
- The separate familiarity experiment uses 4401–4404 and 5401–5404, first six fixtures of the next game day at week 11. Copy the progressed setup and set only forward and defence unit familiarity to 36, the value for zero games together in condition.mts. Preserve match seed, players, lines, starters, fatigue, tactics and staff. This tests the combined effect of all chemistry paths. It cannot identify which path deserves a change.
- Columns give pooled control and progressed rates, then the equally season-weighted paired difference and progressed mean with approximate 95% intervals. Use four seasons per source, half weight per source, independent season means within source and t(3) = 3.182. Supplied rosters share underlying data. Many correlated breakdowns are exploratory. The small intervention sample has limited precision.
- Each release is checked against the report through game totals for attempts and shots. A, S, G and X denote attempts, shots on goal, goals excluding shootout and engine xG excluding blocks per game. Per-game measures include overtime. Clock gaps use both clubs combined and exclude dead time. Zone and held totals are ticks at 10 Hz. Duration, delays, intervals and recovery times are seconds. PP uses report goals per opportunity. Save percentage uses goalie totals.
- A spell starts on a play tick with a holder beyond 25 feet toward the opposing goal and survives passes, loose pucks and rebounds. Exit below 22.5 feet, opponent control, whistle, period change or a change of strength category ends it. EN takes priority over penalty differential, then 5v5 requires five active skaters each. Sampling at tick start misses some instant touches and releases. Unlinked attempts remain in game totals. Recovery counts a later held tick after a live save in the same spell and misses immediate putbacks.
- Retry means another release in the spell. Fast means within two seconds of the last release. The engine rebound flag includes live posts and selected saves. Slot uses attack x between 66 and 88 feet and absolute y below 14. Pressure uses the shoot call's input ≥0.5, including fixed values for some immediate shots. Traffic uses lane clearance below 2.2 feet to goal centre. Score, tactics and strength are measured at release. Their counts describe exposure and selection together, not randomized effects.
