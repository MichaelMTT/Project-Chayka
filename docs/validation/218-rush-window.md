# Solo rush approach in Blue Line Live 0.24.0 (#218)

Based on 3954aa3 (#225). Contract 2 unchanged. Verified all nine archived 0.23.0 sources against the parent after normalizing line endings, relocated imports and the registry export. Earlier archives untouched.

## Decision

[Hockey Canada, Shooting and Scoring, Breakaways](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Downloads/2018/2018-19-shooting-scoring-pathway-e.pdf#page=22) emphasizes changing speed and angle, patience and quick release against the last defender. [NCCP goalie coaching](https://cdn-ca.aglty.io/bc-hockey/image-gallery/coach-page/NCCP%20IS_Goaltending%20Level%202_Handout%20Notes_2022%20EN.pdf#page=15) covers matching the attacker's speed and maintaining depth. Distances below are simulation choices.

Keep the 0.19 solo test after ordinary shooting and outlet selection. Both goalies in, five skaters each, 15 ft/s forward, 8–35 ft to goal along x, within 45 degrees and 12 ft of centre, still inside that corridor 0.4 seconds ahead. Pursuit and support must trail by over five feet now and at that horizon. Override only a lower-value catch more than four feet back. The established close shot, lateral options and regroup decisions remain intact.

For the remaining drives, aiming at x 84 until the next choice (0.7–1.5 s) could take the carrier behind goal. Aim one estimated stopping distance (forward speed squared divided by twice the usual 19 ft/s² acceleration limit) short of the goalie, bounded 10–18 feet from goal. If momentum alone threatens the eight-foot boundary, bring the ordinary decision forward to the last tick before it. No new shot probability, forced outcome or replay edits. An earlier trial advancing every drive's decision added 0.31 goals and 0.89 shots over 256 pairs and was discarded.

## Same-state evidence

League 100, first fixture, adaptation off, home Carry in and Dump and chase, seeds 7001–7003. Trace each successful 0.23.0 pass selection that retained the holder. Replay independently through the previous tick, transfer into current as in tests/js/soloRush.test.cjs and run through the next scheduled choice. Of 16 drives, eight reached or passed the goalie before that choice versus zero now. Five still progressed past x 81 versus 14 before. Shots at that choice fell from three to two, passes from 13 to 12, with two carries. Some players slow enough for traffic to catch up. This does not resolve all finishing decisions.

- Seed 7001 Carry in tick 34785 p709 went from passing at x 90.3 to a breakaway shot at 79.8.
- Seed 7003 Dump and chase tick 24749 p701 in the opposite direction passed at x 82.0 with company instead of 91.5. Coordinates are attack-relative.

Run node scripts/replay-audit-218.mjs --rush-base then without the flag. Fresh games diverge. Broad backward passes rose from 6/42 to 13/62. Of the 13, four were above the 35-foot zone, eight outside the current or projected angle/width test and one had closing traffic. None met the full clean-lane gate. This does not establish that every pass was optimal. Home dumps remained distinct at 52/244 vs 123/255 (previously 63/248 vs 141/256). Both versions matched all six JSON round trips including subframes.

Over 219,000 running frames and 2,576 routine changes there were zero active strength violations, carrier losses, early entries or distant exits. Still 3,123 team frames listing extra bodies including retirees. One separate replay issue surfaced in 84 frames with the away team short and its goalie pulled (7001 Dump and chase, P3 0:42.8, 4–1, p894). Inferred departures disagreed with engine membership. The six controls had zero such disagreements. Investigate separately before promotion.

## Calibration

Use scripts/runtime-math-sample.mjs with versions 0.23.0 and 0.24.0, 512 schedule indices per league and default adaptation. Second run changes league 100 to 2026 and match seed base 7001 to 17001. Goals include shootout decisions.

| League | Goals before / after | Shots before / after | PP goals/chances before / after |
| --- | --- | --- | --- |
| 100 | 6.281 / 6.318 | 58.428 / 58.648 | 622/2755 / 622/2801 |
| 2026 | 5.869 / 5.891 | 57.754 / 57.295 | 613/2886 / 595/2800 |

Combined 1,024 pairs moved from 6.075 to 6.104 goals, 58.091 to 57.972 shots, 21.89% to 21.73% PP and 78.11% to 78.27% implied PK. Changes of +0.029 goals and −0.119 shots are smaller than paired standard errors of approximately 0.085 and 0.290. League 100 alone remains high. These generated schedules do not prove full-season calibration.

## Windows verification

142 focused tests passed. Five new fixtures plus the historical divergence input matched report, event, state and raw frame hashes across Node, Electron main and the Vite renderer (node tests/electron/runtimeMath.cjs). All six fresh results reopened via isolated IndexedDB, Continue, Instant, score, Watch the game and Back. Includes regulation, OT, SO, playoff and coached inputs. No historical repair, other platform check or visual pacing review.

Uninstrumented npm run build:game also passed overtime (5–4) and shootout (3–2) via a temporary extraTime.cjs targeting 0.24.0 with a one-second wait before the Back focus assertion. Immediate focus was not tested. npm run check passed after formatting. The full JavaScript run passed 827/828 with only the in-progress link to this note failing. Reran the document tests after adding the note.
