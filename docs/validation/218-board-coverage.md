# Five-on-five board coverage in 0.26.0 (#218)

Candidate from #227 at 0f67c4a. Verified all nine frozen 0.25 modules against that parent after import relocation, export renaming and line ending normalization. No changes to the frame contract, goalie timing, shot model or presentation.

## Why

[Topher Scott's layered coverage](https://www.icehockeysystems.com/print/system/standard/1518686) keeps net-front protection through corner switches. [Hockey Canada's developing defence material](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Downloads/2020/developing-defence-overview-e.pdf#page=22) stresses protecting the inside and taking away passing lanes. The [Columbus drill](https://nhlcoaches.com/wp-content/uploads/2024/02/NHLCA-Feature-Drill-March-1-2024.pdf) gives the offensive counterpart, with a wall play creating slot and net-front threats. The engine's numerical distances are design choices.

In live.mts, think sends two checkers to deep board pressure before asking defendSpot for the remaining players. In 0.25 the far defender could still draw net front while checking second. The weak winger could draw the slot while checking with the centre. With both goalies in and five skaters each, the other defender can now take net front. When both defenders chase, the centre takes it. When the centre and weak winger chase, the strong winger takes the slot. Target coordinates, pursuit selection, marking, spreading and coverage tactics stay intact. A target does not guarantee timely arrival.

## Reproduction

Run node scripts/board-coverage-218.mjs 4. League 100, default tactics, schedule index seed modulo schedule length, seeds 7001–7004. Both teams, settled defence against a held puck, attacking coordinates x below −60 ft and absolute y above 20 ft, two checkers. Of 786 original decisions, five had an empty net. Across the 781 eligible decisions 0.25 had 74 missing net-front targets and six missing slot targets. The new assignments on those same states missed neither. Seed 7001 lost the slot at tick 7857 (2/1), and net front at 7902 (4/3). The mirrored tests cover all ordered pairs in four coverage systems and three plans, preserve already correct assignments and compare excluded situations with the archive.

Run node scripts/board-coverage-218.mjs 128 --windows. Start each version one tick before the first missed assignment in each 0.25 game. Measure up to 15 ticks of running play, ending at a whistle. These are correlated frames in selected situations, including the immediate aftermath of a possession change.

| Physical measure | 0.25 (1,887 frames) | 0.26 (1,895 frames) |
| --- | ---: | ---: |
| Within 10 ft of (−83,0) | 54.95% | 73.19% |
| Within 13 ft of (−70,0) | 85.53% | 88.34% |
| Both areas, distinct skaters | 41.34% | 59.53% |
| Within 9 ft of puck | 51.35% | 52.30% |
| Free opponent in the slot | 47.32% | 39.74% |

Run node scripts/board-coverage-218.mjs 256. Whole games diverge. On 55,257 baseline decisions, 5,235 missed net front and 379 missed the slot. The new picker had zero omissions or duplicate targets on both the baseline and 55,084 fresh decisions. Physical coverage rose from 80.31% to 81.00% at the net and 86.64% to 86.87% in the slot. Pressure rose from 55.28% to 55.61%. Free slot opponents fell from 20.58% to 20.35%. In just the first 48 games that last metric worsened from 19.63% to 21.06%.

## Wider checks

Use each --version with scripts/shapelab.mjs 128 1 --from=8001. Across sustained own-zone play, home net-front coverage rose 61.3% to 62.4%, slot coverage 69.6% to 70.3%, pressure slipped 52.9% to 52.7% and a free opponent in the slot fell 13.0% to 12.9%. Neutral gap held at 2.5 ft and skaters ahead of the puck on entry at 26.9%. The earlier 48-game sample from 7001 showed free opponents up 12.2% to 12.9%. These checks do not establish improvement in every system. Motionlab 8 1 found zero jumps over 4.5 ft and unchanged median/99th percentile speeds of 14/27 ft/s. Disc overlap rose 26.9% to 27.1%. Effects 12 1 --only=^coverage: still distinguished systems, including +0.65 xG against for man-to-man in the candidate. That sample cannot establish tactic balance.

Use scripts/runtime-math-sample.mjs with 0.25.0 and 0.26.0, 512 pairs per generated league, schedule from index zero, default adaptation. Goals include shootouts.

| League / first match seed | Goals before / after | Shots before / after | PP goals/chances before / after |
| --- | --- | --- | --- |
| 100 / 7001 | 6.318 / 6.291 | 58.648 / 58.658 | 622/2801 / 610/2767 |
| 2026 / 17001 | 5.891 / 5.834 | 57.295 / 57.916 | 595/2800 / 613/2966 |

Combined goals 6.104 to 6.063, shots 57.972 to 58.287, PP 21.73% to 21.33%, implied PK 78.27% to 78.67%. Paired differences −0.042 goals and +0.315 shots are smaller than approximate standard errors 0.097 and 0.342. Shots exceed the 58 target. Check independent season calibration before promotion.

On Windows, node scripts/replay-audit-218.mjs matched six fresh and reopened games over 222,722 running frames and 2,556 routine changes, with zero active-count, carrier or departure errors. Home dumps were 42/235 for Carry in vs 123/256 for Dump and chase. The historical 84-frame test runs today's frame writer on 0.25 game states because earlier coverage decisions change the seeded path. Running node tests/electron/runtimeMath.cjs matched reports, events, states and raw motion across Node, Electron main and bundled renderer, including fresh creation and reopening of all six cases. No visual pacing review or other OS check.
