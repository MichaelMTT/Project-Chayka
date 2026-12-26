# M1 real-player attributes

Measured on 0.5.4-beta.1 with J1 through J3 (48298e9), using the default live engine.
Run `node scripts/tunelab.mjs 800` for generated teams and repeat with `--local`
for supplied lineups. Both use league seeds 100-104 and game seeds 7001-7800.
Goals exclude the shootout winner.

| Per game | Supplied before | Supplied after | Generated |
| --- | ---: | ---: | ---: |
| Goals | 6.65750 | 6.28625 | 6.16625 |
| Shots | 71.56 | 68.15 | 68.37 |

For active skaters on seed 100, take the population standard deviation within each
player across skating, shooting, passing, puck, defence and physical, then average by role.

| Role | Before | After | Generated | Shooting before | Shooting after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Centre | 1.92 | 4.23 | 4.29 | 83.9 | 83.4 |
| Wing | 2.19 | 4.23 | 4.18 | 83.7 | 86.3 |
| Defence | 2.02 | 5.98 | 5.96 | 83.2 | 73.1 |

All 760 imported overalls and faceoff ratings matched the previous conversion,
including the existing faceoff constraint on one centre. Active payroll stayed at
2,942,600,000. Defenders with Quick release fell from three to zero under J2.
These are calibration samples. They do not establish long-term career balance.
