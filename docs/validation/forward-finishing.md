# Supplied forward finishing on live 0.10.0

Supplied shooters had an advantage while expected goals were similar. On league seeds 200-204, first-line forwards averaged 89.40 in engine shooting versus 87.00 generated. The new conversion gives 87.38. Goalie ratings were left alone. All 760 supplied overall and faceoff ratings matched the previous conversion.

Run node scripts/tunelab.mjs N --leagueSeed=L --gameSeed=G with the values below and repeat with --local. For earlier builds without seed flags, use the corresponding starting seeds in the same harness. Values are goals per game, excluding shootout winners, rounded to three decimals.

| N per roster | L | G | Generated | Supplied before | Supplied after |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 800 | 100 | 7001 | 6.369 | 6.569 | 6.281 |
| 800 | 200 | 17001 | 6.313 | 6.713 | 6.514 |
| 2400 | 300 | 27001 | 6.240 | 6.503 | 6.333 |
| 1600 | 400 | 37001 | 6.177 | Not run | 6.304 |

The last row uses fresh seeds after calibration. Its gap is 0.127. Across all 5,600 games per roster the weighted difference is about 0.09. One 800-game group still has a rounded difference of 0.201. Treat the 0.20 target as a calibration check rather than a guarantee for every seed. League scoring still tends to exceed the 6.03 reference.
