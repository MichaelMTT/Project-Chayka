# Penalty exposure and possession audit

Protocol 7913e33d, engine e3404edb, trial 0.36.0-lab.combined.1-df6ca9cadf1de069.
Use node scripts/sprintBuild238.mjs --combined, node scripts/exposure238.mjs,
node scripts/exposureSummary238.mjs and node scripts/exposure238.mjs --audit.
Synthetic fixtures only. Observer applied in memory to the generated graph.
No grade, probability, rule, routing or registry edits. 1,120 traced games.
All assessed totals and stock entry classifications reconcile. The 24 mixed
neutral controls sampled against stock matched, 72 instrumented vs bare results
matched including active grades, and all 33 historical fingerprints passed.

## Minutes

Paired differences per game with nominal 95% Student intervals over league
means. Original and fresh results stay separate. Minutes include misconduct.
Checks sum eligible stick, hit, battle, clear and scrum rolls. Expected flags
sum their conditional probabilities along each realized path. Flags are triggers,
not guaranteed penalties. Fights use a shared hit roll after the hit foul check
fails and are reported separately. Repeated ticks are not independent trials.

| Panel          | Pairs |       PIM | Difference [95%]    |      Checks | Expected flags |   Flags | Fight minutes |
| -------------- | ----: | --------: | ------------------- | ----------: | -------------: | ------: | ------------: |
| Original 40/60 |    32 |   428/358 | −2.19 [−4.06,−0.32] | 29422/30456 |  189.60/192.26 | 187/154 |         20/40 |
| Fresh 40/60    |    96 | 1400/1290 | −1.15 [−3.25,+0.95] | 89416/89358 |  567.09/569.66 | 604/540 |        80/110 |
| Neutral/mixed  |    96 | 1266/1336 | +0.73 [−1.16,+2.62] | 88584/90533 |  565.79/572.77 | 547/579 |         70/70 |

Original −16.36% remains a failure. Its minutes difference decomposes into
stick −44, hits +18, battles −18, clear −8, scrums −38 and fights +20.
Fresh −7.86% is driven by different sources (−30, −74, −58, −4, +26, +30).
Fresh hit checks actually increased 3243 to 3413, expected hit flags 63.30
to 66.11 and observed flags fell 74 to 51. Battle checks fell 33908 to
33372, expected flags 91.55 to 90.10 and observed 114 to 82. These patterns
do not support a general reduction in risky interactions. Mixed +5.53% goes
the other direction. Path divergence changes random draw assignments.
No same-roll causal interpretation or equivalence claim.

| Single 40/60 (48 pairs each) | Δ PIM/game [95%]    | Δ expected flags/game |
| ---------------------------- | ------------------- | --------------------: |
| Strength                     | +0.50 [+0.02,+0.98] |                 +.003 |
| Net front                    | −0.75 [−3.00,+1.50] |                 −.003 |
| Offensive awareness          | +0.90 [−1.80,+3.59] |                 +.088 |
| Defensive awareness          | +1.06 [−1.48,+3.60] |                 +.068 |
| Gap control                  | +0.27 [−2.32,+2.86] |                 −.042 |
| Passing                      | −1.56 [−3.40,+0.28] |                 +.084 |
| Interception                 | +1.38 [−0.68,+3.43] |                 +.029 |

No single PIM contrast survives Bonferroni across seven arms. Defensive awareness
added 13.31 eligible stick rolls/game and gap control removed 3.65 clear rolls/game
as exploratory diagnostics among many endpoints. Neither demonstrates a PIM cause.
No compensating penalty adjustment. Keep 10% gate and 32-club runs on hold.

## Mixed profiles, both teams

Stock entries 16900→16740 (−1.67/game [−4.52,+1.19]). Dumps booked 4965→4927,
raw forward crossings 4706→4657, excluding delayed offside 2547→2438. Carries
11424→11294 and in-flight passes 511→519 reconcile to entriesCarried. First
attacking control within two seconds before opposing possession or exit was
8→14 for clean dumps and 28→31 for passes. This includes recoveries, not only
intended catches. Dump origin survives loose deflections until control, stop or
crossing. These are directional crossings, not evidence of a successful forecheck.

At tick +20 the attacking team held the puck on 4453→4476 carries, 10→13 pass
crossings and 5→9 clean dumps. Overall 4468/14482 (30.85%) vs 4498/14251
(31.56%). Difference in retained count +0.31/game [−1.54,+2.17]. Strict zone
exit at x≤25 in attacking coordinates, whistle or opposing control ends a window.
Loose stretches allowed. Quick goals and unresolved flights do not count.
This is a diagnostic of simulated control, not a real-world success benchmark.
Review unusually low dump and pass recovery with tape before drawing tactical
conclusions. No new goalie work, supplied data, native or season runs.
