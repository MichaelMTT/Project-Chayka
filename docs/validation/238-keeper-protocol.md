# Broad goaltending in open play: audit, mechanism and gates

Fixed before any candidate code existed. Base d23113bc, 0.36.0-lab.draw204-9c1b65ecd851b8d9. Open play
only. The shootout trial on `claude/trusting-ptolemy-6z3tgl` stays parked, and its seeds stay unplayed.

## Audit of draw204

`node scripts/keeper238/audit.mjs`, seeds 9610001 to 9610016. Every shot on target in real generated
games is answered again by a stand-in keeper from the same place, with the same puck and skaters.

~~~
shots on target 3664 stand-in agrees   99.9
goals %                              under 15   -25   -40    40+   all
as played                              18.4   16.3    7.0    5.3   10.3
base                                   18.4   16.3    7.0    4.9   10.2
tracking=20                            19.2   19.9   11.6    9.3   13.9
glove+blocker+lowCoverage=20           34.5   29.5   18.3   16.7   22.9
positioning=20                         18.4   16.3    7.0    4.9   10.2
lateralSpeed=20                        18.9   16.5    8.0    5.5   10.8
recovery=20                            18.4   16.3    7.0    4.9   10.2
reboundControl=20                      18.4   16.3    7.0    4.9   10.2
endurance=20                           18.4   16.3    7.0    4.9   10.2
puckHandling=20                        18.4   16.3    7.0    4.9   10.2
composure=20                           18.4   16.3    7.0    4.9   10.2
tracking=35                            18.4   19.2    9.7    6.7   12.1
glove+blocker+lowCoverage=35           27.7   23.3   12.8   10.3   16.7
positioning=35                         18.4   16.3    7.0    4.9   10.2
lateralSpeed=35                        18.7   16.3    7.4    5.0   10.4
recovery=35                            18.4   16.3    7.0    4.9   10.2
reboundControl=35                      18.4   16.3    7.0    4.9   10.2
endurance=35                           18.4   16.3    7.0    4.9   10.2
puckHandling=35                        18.4   16.3    7.0    4.9   10.2
composure=35                           18.4   16.3    7.0    4.9   10.2
tracking=65                            17.5   11.2    4.7    3.7    7.9
glove+blocker+lowCoverage=65           14.5   10.4    4.3    2.6    6.7
positioning=65                         18.4   16.3    7.0    4.9   10.2
lateralSpeed=65                        18.2   16.1    6.8    4.7   10.0
recovery=65                            18.4   16.3    7.0    4.9   10.2
reboundControl=65                      18.4   16.3    7.0    4.9   10.2
endurance=65                           18.4   16.3    7.0    4.9   10.2
puckHandling=65                        18.4   16.3    7.0    4.9   10.2
composure=65                           18.4   16.3    7.0    4.9   10.2
q55                                    18.4   16.3    7.0    4.9   10.2
q95                                    18.4   16.3    7.0    4.9   10.2
0.35.0 formula, quality 55             23.0   18.7   14.5    8.0   14.5
0.35.0 formula, quality 65             20.4   16.5   12.7    6.9   12.7
0.35.0 formula, quality 75             18.0   14.5   11.0    5.9   11.1
0.35.0 formula, quality 85.48          15.7   12.6    9.5    5.1    9.6
0.35.0 formula, quality 90             14.8   11.8    8.9    4.7    9.0
0.35.0 formula, quality 94.6           13.9   11.1    8.4    4.4    8.5
~~~

| Part of a save | Reads in draw204 | Broad rating |
| --- | --- | --- |
| `plane()`: body, legs, hands | glove, blocker, lowCoverage as feet of reach | none |
| `delay()`, misread | tracking | none |
| `tend()`: angle before the shot | positioning | none |
| `push()`: across the crease | lateralSpeed, recovery, endurance | none |
| Covers the puck after a save | literal 75 where 0.35.0 reads goaltending | removed |
| Juicy rebound after a save | literal 75 where 0.35.0 reads goaltending, and reboundControl | removed |
| Save odds | replaced by `plane()` | removed |

So the rating was removed in three places and put back in none. The linked route relies on it still
working: a `legacy-prior` grade is ignored on purpose, because its rating "is the base already used".
A generated `profile()` grade is an offset around 50 and never reads the rating. Neither is a second copy.

## Mechanism

`base = k * (g.r("goaltending") - reference) / 25`, in the grade units `plane()` already uses. It is
added to the grade of whichever part meets the puck, glove, blocker or low. That is one path: a better
keeper covers a little more of the net. No save probability, no shot type, no random number. Not read
by tracking, angle, movement or the shooter's choice of spot.

The two decisions after a save read the rating again with 0.35.0's own numbers, .003 and .006 a
point, counted from the same reference.

`reference` is the quality behind a rating of 88, the median starter of generated 8-club leagues
(mean quality 85.3; 84.6 with 32 clubs). A keeper of exactly 88 plays draw204 unchanged.

Skill grades stay offsets on top. A `legacy-prior`, `unknown` or missing grade is 0, so the rating
counts once. The rating is a fallback legacy prior, not a measurement of glove, blocker or legs.

**One number is chosen:** k from 0.20, 0.25, 0.30, 0.35, 0.40 or 0.50, on seeds 9620001 to 9620016. Take
the one whose change in log odds of a goal between qualities 55 and 94.6, on the same shots, is
nearest to the 0.35.0 formula on those shots. League balance is not looked at for this choice.

## Gates

**A. Exact**
1. All keepers rated 88: whole games equal draw204 apart from the version, with no grades and with mixed grades, and in the 33 recorded situations.
2. Neutral grades equal no grades.
3. draw204, 0.35.0 and every frozen engine are unchanged, files and recordings.
4. The shootout code is unchanged.
5. Linked route, real-player rows generated by the test in the supplied format: keepers of 55 and 95 differ, their grades are `legacy-prior`, and replacing those grades by `unknown` changes nothing.

**B. Same shots**, seeds 9630001 to 9630032
1. 55 concedes more than 95 in each distance band, at each net, at even strength, on the power play and short-handed. The 95% interval by league excludes zero for the total and every band.
2. No shot saved at 55 is a goal at 95.
3. The change in log odds is 0.67 to 1.5 times the formula's.
4. At 55, 88 and 95 alike, grades 30 against 70 still matter for tracking, glove, blocker and low coverage, each interval excluding zero. Glove, blocker and low coverage change only shots that pass their own part.
5. Broad rating and grade together move the reach by exactly the sum of the two.

**C. Matched games**, seeds 9640001 to 9640064, four games, one club's keepers at 55 then 95, each side once, candidate and 0.35.0
1. Goals against fall, 95% interval by league excluding zero.
2. The fall is 0.5 to 1.5 times that of 0.35.0.
3. Shots by either club, hits and penalty minutes of the game change by less than 10%.

**D. League balance**, once, only if A to C pass: 1,024 new leagues, 9650001 to 9651024, four games, tactics
varied as in the draw204 confirmation. All 18 existing limits, both order checks and neutral equal to
no grades. Power-play goals and high-danger saves are reported beside them without a limit, since the
existing 18 have none.

A failed gate stops the candidate. Limits, seeds and k are not changed afterwards.
