# Faceoff plays, live 0.13.0 (M8)

`node scripts/faceoffLab.mjs 1000 8 --from=1000 --set="drawAttack:Point shot,..."`. Both clubs use the same play in one zone and hold the puck in the others. Invented 32-club leagues.

Per 100 draws won, within 20 seconds and before the next draw. Expected goals carry a margin of roughly 0.05.

| Zone, play | Shots for | Expected goals for | Against | What it trades |
| --- | --- | --- | --- | --- |
| Attack, hold the puck | 82 | 3.72 | 0.63 | |
| Attack, point shot | 96 | 3.58 | 0.59 | More shots, from farther out, and fewer pucks lost |
| Attack, shot from the slot | 87 | 3.85 | 0.63 | Few more shots, from closer |
| Attack, across to the far point | 89 | 4.11 | 0.66 | The best chances, and more pucks lost: 11.1 against 9.9 |
| Neutral, hold the puck | 38 | 1.73 | 0.84 | |
| Neutral, up the wing | 39 | 1.83 | 0.90 | More carried entries (54 against 49), and more entries the other way |
| Neutral, dump it in | 34 | 1.81 | 0.84 | In the zone more often (83 against 72), with fewer shots |
| Own, hold the puck | 24 | 1.13 | 1.08 | |
| Own, up the boards | 25 | 1.14 | 1.13 | Out sooner, and more pucks lost: 14.6 against 11.9 |
| Own, behind the net | 23 | 1.08 | 1.03 | Safer at both ends |
| Own, clear the zone | 21 | 0.99 | 1.03 | Gives up the attack |

A point shot or a slot shot is only taken when the lane is open. In 24 followed games a clean win led straight to a shot in 84 of 102 point-shot plays and 43 of 101 slot plays. Otherwise the club keeps the puck.

A club wins about 14 draws a game in the attacking zone, power plays included, so the best play against holding the puck is worth about 0.05 expected goals a game at most.

## Rating and Faceoff ace

2,400 games each from 3000, assistants choosing, with only the home centres changed. The margin on one expected-goal difference is 0.023, so about 0.03 on a comparison.

| Home centres | Draws won | Home and away plays a game | Expected goal difference |
| --- | --- | --- | --- |
| As they are | 50.4% | 11.9 and 11.8 | +0.175 |
| 10 more faceoffs | 53.9% | 14.0 and 9.7 | +0.234 |
| Faceoff ace, top tier | 54.3% | 14.4 and 9.4 | +0.233 |
| 0.12.0, as they are | 50.5% | none | +0.194 |
| 0.12.0, 10 more | 53.8% | none | +0.234 |

Draws and plays differ clearly. The gain in expected goals, about 0.06 a game, is about two margins and not certain. It is not measurably larger than on 0.12.0.

## League totals

The same 2,400 games: 5.93 goals and 6.00 expected on 0.13.0, 6.00 and 5.97 on 0.12.0. `faceoffs-0.13.0.json` has 800 games against the NHL 27 targets.

What NHL 27 or the NHL gets out of set plays was not measured. How strong they are is a design choice.
