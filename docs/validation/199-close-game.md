# When playoff calls happen (#199)

**Test timing before changing the overall rate.** Across three complete NHL postseasons, the seven selected minor categories fell from 4.41 calls per 60 close minutes before 50:00 to 2.18 in the final ten minutes and 1.33 in overtime. Live 0.17.0 stayed near four throughout. The [original paired benchmark](199-playoff-penalties.md) found identical regulation calls across 1,312 regular/playoff pairs and fewer overall power plays in Live than in recent NHL playoffs.

## Coverage and rates

Both teams combined. Cells show selected assessments per 60 game minutes. All includes every score and overtime. The other regulation columns count only time tied or within one goal. Last five is a subset of late. Bracket links identify the complete fields. Game totals and seconds reconcile exactly to half the [team totals](199-nhl.csv), and assessment totals before selection match after excluding penalty shots.

| Playoffs | Games | Assessments | All | First 50 close | Last 10 close | Last 5 close | OT | Late calls / minutes | OT calls / minutes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [2024](https://api-web.nhle.com/v1/playoff-bracket/2024) | 88 | 692 | 3.94 | 4.20 | 2.80 | 2.77 | 1.44 | 24 / 514.32 | 4 / 167.08 |
| [2025](https://api-web.nhle.com/v1/playoff-bracket/2025) | 86 | 748 | 3.99 | 4.42 | 2.18 | 2.10 | 0.88 | 16 / 439.60 | 4 / 272.37 |
| [2026](https://api-web.nhle.com/v1/playoff-bracket/2026) | 82 | 799 | 4.13 | 4.61 | 1.46 | 1.09 | 1.69 | 11 / 450.57 | 8 / 283.48 |
| Pooled NHL | 256 | 2,239 | 4.02 | 4.41 | 2.18 | 2.03 | 1.33 | 51 / 1,404.48 | 16 / 722.93 |
| Live | 328 | 2,019 | 4.19 | 4.17 | 4.09 | 4.02 | 3.71 | 123 / 1,803.89 | 41 / 663.76 |

Count two-minute player minors with exact labels hooking, holding, interference, tripping, slashing, cross-checking or roughing. Exclude a call when the opponent also receives any non-penalty-shot assessment at the same period and clock. This approximates unpaired calls. It does not resolve cancellation rules, net manpower or power-play opportunities. Multiple same-team calls can count. The labels are proxies for discretion. They cannot identify the severity of a particular play.

Use [NHL Gamecenter scoring and penalty summaries](https://api-web.nhle.com/v1/gamecenter/2025030112/landing) and Live period clocks. Integrate score margins between goals, splitting intervals at 50:00 and 55:00. Use the score immediately before a same-time goal. A third-period call exactly on a cutoff enters the later window. OT starts in period four and ends at the winning goal. NHL timestamps have second resolution and Live uses tenths. Pool by summing calls and seconds before division.

## Sensitivity and uncertainty

Restricting selection to the first four categories gives the following rates. The late regulation excess becomes less certain.

| Sample | All | First 50 close | Last 10 close | Last 5 close | OT |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2024 | 2.63 | 2.90 | 1.98 | 2.31 | 1.08 |
| 2025 | 2.64 | 3.06 | 1.91 | 1.80 | 0.88 |
| 2026 | 2.76 | 3.17 | 0.93 | 0.54 | 1.48 |
| Pooled NHL | 2.67 | 3.04 | 1.62 | 1.59 | 1.16 |
| Live | 2.79 | 2.79 | 2.33 | 2.29 | 2.62 |

With 10,000 independent whole-game bootstrap resamples per group (seed 199), percentile 95% intervals for Live minus pooled NHL per 60 are **−0.15 to +0.49 overall**, **+1.01 to +2.80 late** and **+0.98 to +3.91 in OT** for seven categories. For four categories they are −0.06 to +1.44 late and +0.29 to +2.66 in OT. Late slashing alone accounts for 27 Live calls versus three NHL calls (0.90 versus 0.13 per 60). Late tripping is similar (28 versus 20, or 0.93 versus 0.85 per 60).

For a future versioned experiment, use **2.2 late and 1.3 OT** as provisional seven-category reference rates per 60. Compare against the observed season spans of 1.46–2.80 and 0.88–1.69. Only 16 NHL OT calls qualified. Avoid hard caps, blanket multipliers or suppressing mandatory and dangerous-play sanctions. Check early and full-game rates, PP/PK, scoring and replay compatibility on matched seeds. Examine late slashing first.

The intervals ignore dependence within teams and series. One generated league with opening lineups does not model postseason selection. The 2026 split motivated the analysis. Both earlier seasons show the same direction. These data cannot distinguish changes in player behavior from changes in officiating or establish a playoff-specific effect versus regular-season close games. Obtain the tester recording and match the infraction, score, time and event IDs before attributing the report to engine behavior.

## Reproduce

From the repository root with PowerShell 7 and Node 24, run `./scripts/close199.ps1` then `node scripts/close199.mjs`. The first command reads the three official brackets and each completed game's landing endpoint. The second checks coverage, scores and penalty totals, prints minutes and [count, rate] pairs in the table order, then resamples games. A missing game fails the coverage check. No missing game is imputed.

The scripts use `chayka-199-close-v1` under the system temporary directory. Use a fresh temporary directory for a clean download and simulation. The cached control was generated at `afc305c` with league seed 5001 and every fourth playoff setup from indices 0 through 1311. The analysis at base `03b1c6f` checks all 328 indices and replays index zero for event equality. It reuses the other cached results. On newer builds the script selects the frozen Live 0.17.0 engine explicitly. These rates describe that historical control. Current engine calibration requires a new comparison. Only aggregate results are committed.
