# Advanced stats from franchise saves

The mapped player statistics frame in `vendor/editor/nhl27_stats.py` provides season totals and total ice time in seconds. The schedule reader exposes completed scores. Availability varies by league, season and game type.

| Metric | Status | Inputs |
| --- | --- | --- |
| All-situations goals, points, shots, hits and blocks per 60 | Implemented | Count × 3,600 ÷ seconds played |
| Faceoff win percentage | Implemented | Faceoffs won ÷ faceoffs taken |
| Net takeaways | Implemented | Takeaways minus giveaways |
| Position percentiles | Calculable | Comparable records in the same league, season and game type plus a minimum sample |
| Last 5 or 10 team games | Calculable | Completed results and scores |
| On-ice Corsi and Fenwick | Inputs unverified | Attempts for and against, shot outcomes, and on-ice attribution. Skater blocks are defensive credits and cannot identify the shooter's blocked attempts |
| Strength-specific rates | Inputs unverified | Event counts and time on ice for the same strength state. Power-play point totals alone cannot give PP points per 60 |
| xG, xGA and goals saved above expected | Inputs unverified | Shot-by-shot location, type, manpower and other context, together with goalie attribution for goalie metrics |

Missing counts and zero denominators display as unavailable. A player's shots on goal and season shooting percentage describe volume and conversion. They lack the shot context needed to estimate chance quality.

[MoneyPuck's model notes](https://moneypuck.com/about.htm) describe the use of shot location, type, prior event, shift time, manpower, off-wing and empty-net information. Its [shot data documentation](https://moneypuck.com/data.htm) describes coverage of goals, saved shots and misses. The Blue Line calculations use franchise data only.
