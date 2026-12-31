# #218 — skate around the goal frame

Local 0.34.0 candidate from 2f511c5392d2b51df41fc90e98050b81951ce97c. Contract 2 is unchanged. The nine 0.33.0 files match that tree after resolving relative imports, the adapter export name and line endings. No historical file changed. New games can diverge after the first changed path.

## What the rink showed

Electron ran the actual Rink component and MatchController with generated replayLineup teams, completeUnits, adaptation off, Full match playback at 1× in a disposable hidden profile. Six-second 1600 × 704 canvas captures took 6.0–6.1 wall seconds. Reviewed the sequences against ten engine samples per second. Times are elapsed tape seconds including whistles.

| Seed and window | Frozen 0.33 | Same starting positions with 0.34 movement |
| --- | --- | --- |
| 7001, 37.2–43.2, 5v5 | p714 crosses inside the left goal at 40.2–40.3. | At 40.2 the skater is outside the post at (−89.9, −4.5), then turns into the crease area. The rest of the possession changes. |
| 7002, 50.4–56.4, 5v5 | After the pass, p888 returns through the right cage at (92.2, 2.6) at 53.4. | p888 goes behind at (94.5, −1.1), turns past the post and returns to open ice. |
| 7002, 435–441, 4v5 | After the wide shot p876 occupies the left goal for 26 consecutive ticks, 438.0–440.5. | The same shot and pass occur. At 439.0 the forward stays in front at x = −88 instead of −90.2. |
| 91602, 4291.3–4297.3, 3v3 | p703 drives the inside lane and shoots at 4294.5. | Identical release, player and six sampled one-second positions. |

The original engine's own coordinates cross the cage. Interpolation alone cannot fix this. For direct comparisons, the temporary test harness used old skating until each clip started, then switched to the candidate. These are controlled experiments using temporary state. Archived recordings always play on the original engine. Starting 7002 on 0.34 from the opening draw instead produces a different rush and a p702 entry in the second window. Additional fresh 0.34 clips showed a 3v3 carry and a puck out of play (7003 at 4028) and 4v5 recovery to the wall (7001 at 1916). No production save, installed game, viewer code or third-party assets were used.

## Native reopen

A temporary copy of tests/electron/runtimeMath.cjs used the receiver fixture's league 100, replayLineup with completeUnits, no commands and the versions below. Each game used its own disposable profile. The test booted the bundled app, loaded the generated career from IndexedDB, followed Continue, selected the score, opened Watch the game at 20:00 and returned via Back. It compared the report, events, states and raw motion hashes on Node, Electron main and the reopened renderer. All matched. The quick result digest matched each report.

| Version | Seed | Finish | Motion and frame hash |
| --- | ---: | --- | --- |
| 0.33.0 | 91602 | SO 5-4 | `4fba28f403bb6d61d23b9167c47610cf472bf9df2282444be3107525f16da48e` |
| 0.34.0 | 7025 | SO 2-3 | `0e9761888005ac4107c26a1e128e7ed7b73f89852c553dba615d5c9e0b89c333` |

## Physical rule and limits

Run `node --test tests/js/goalFrame.test.cjs`. The skater keeps the tactical target. When the straight path would enter the cage the next stride aims past a corner. Once both faces are accessible, turn toward the far corner to avoid braking indefinitely. Strides and contact nudges lose only the component into the frame. The 3.4-foot depth and half-width match the game's rink. One foot of centre clearance is a modelling choice. It leaves room behind the goal. The route sweep checks 2,496 start/target combinations across both ends, speed, intermediate positions and arrival. It also checks three real lead-ins and a shove against the net.

This does not model contact with goalies, puck deflections off the mesh, or goal displacement. Icons can still overlap in the crease. Keep those separate from body-centre incursions. No changes to shot probabilities, strategy weights, goalie ratings or the RNG. Changed positions can affect decisions, random draws and scoring downstream.

## Paired full games

Run `node scripts/goal-frame-audit.mjs`. Seeds 73500–73531 use one synthetic opening matchup. Both benches alternate Carry in and Dump and chase by game. Same seed, setup and tactic within each pair. All live skater movements and carrier choices were observed, including choices with no highlight. An incursion starts on a skater's first tick strictly inside 89 < |x| < 92.3 and |y| < 3 after a gap. This conservative check excludes brushes at the posts.

| Both teams | Frozen 0.33 | Candidate 0.34 |
| --- | ---: | ---: |
| Incursions | 4,269 | 0 |
| Skater ticks inside, including carrier | 17,498 | 0 |
| Carrier ticks inside | 1,152 | 0 |
| Skater ticks behind, beyond 94 ft and within 3 ft of centre | 10,822 | 9,448 |
| Active-count mismatches including pulled goalie / missing skater carriers | 0 / 0 | 0 / 0 |
| Goals per game, excluding shootout | 7.313 | 6.625 |
| Shots on goal per game | 58.938 | 58.438 |
| Attempts per game | 115.406 | 115.906 |
| Penalty events per game | 6.938 | 6.125 |
| Power play | 51/201 (25.4%) | 45/174 (25.9%) |

Approximate 95% paired t intervals for the per-game difference are −1.64 to +0.27 goals, −4.14 to +3.14 shots and −1.96 to +0.33 penalty events. None establishes a reliable change. Both arms exceed the project goals, shots and PP targets. Behind-net time drops by 12.7% and needs broader review. This single matchup is insufficient for promotion or tuning. Check representative progressed seasons on the integrated tree.

### Entry and regroup checks

Only evaluate carriers more than 1 ft past centre through the attacking blue line, moving ahead at least 12 ft/s with their goalie in and no early teammate. Open requires pressure <= 0.22 and every projected defender more than nine feet away over one second. Contested means this same eligible setup fails the pressure or lane check. A back pass targets a catch more than five feet behind the carrier, including pass error. These are choices, not completed passes or independent rushes.

| Decisions with a backward target / dump | Frozen 0.33 | Candidate 0.34 |
| --- | --- | --- |
| 3v3 open | 0 / 0 of 23 | 0 / 0 of 30 |
| 3v3 contested | 11 / 3 of 31 | 6 / 12 of 37 |
| Other strengths open | 7 / 73 of 1,352 | 5 / 70 of 1,294 |
| Other strengths contested | 1,210 / 589 of 4,309 | 1,203 / 616 of 4,421 |

Across all zones 98/125 and 136/203 backward 3v3 passes faced pressure above 0.22. Neither sample showed a backward target from a pressure-free solo lane 8–20 ft from the goal line and within 10 ft laterally. A regroup can maintain possession under pursuit. Remaining low-pressure passes need individual review before classifying them as errors. Contested 3v3 dumps are a small but important follow-up, especially whether a tired line actually gets a change. All entry-zone dumps by tactic were 507 vs 1,164 on 0.33 and 523 vs 1,208 on 0.34 (Carry in vs Dump and chase). Different seeds across styles make these descriptive totals only.

### Controlled overtime check

Start the same lineup at overtime with seeds 91301-91324, using the openPeriod setup from overtimeBreakaway.test.cjs. Run both clubs on Carry in, then replay each seed with both on Dump and chase. At each 3v3 choice between centre and the blue line, log openEntry, the target in flight after send, and calls to dump. Check for the first holder within four seconds of a backward pass, or at least one departing skater within eight seconds of a dump. End observation at a whistle or strength change.

| Style | Open choices | Other choices | Backward targets, team recovered | Dumps, live change followed |
| --- | ---: | ---: | ---: | ---: |
| Carry in | 146 | 259 | 48 of 54 | 47 of 57 |
| Dump and chase | 108 | 204 | 36 of 43 | 51 of 71 |

No open choice produced a dump or backward target. Other choices include slow carriers and players waiting for a teammate to clear, as well as contested paths. Of 97 backward passes, 84 went to the same team first, three to the opposition and ten had no holder in four seconds. On 108 of 128 dumps a skater was due for relief. A change after a dump does not prove intent. Keep the outlets and check the remaining non-change dumps individually before changing the choice.

## Hockey references and next checks

- [Hockey Canada, Developing Skilled Defencemen, slides 12–17 and 22](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Downloads/2020/developing-defence-overview-e.pdf#page=12) covers quick outlets, reverses, protecting the inside and recovering to the net. Check that the second defender keeps inside leverage while the first pressures.
- [Hockey Canada, coach evaluation manual, p. 27](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Coaching/NCCP/Downloads/hp1-delegate-coach-field-evaluation-manual-e.pdf#page=27) frames turnover recovery through inside coverage and pressure from behind. [USA Hockey on zone entries](https://www.usahockey.com/news_article/show/775908-creating-offense-with-zone-entries-and-puck-support) describes staggered support. Check the trailer separately from a weak retreat.
- [Hockey Canada, Goaltending Pathway](https://cdn.hockeycanada.ca/hockey-canada/Hockey-Programs/Players/Goaltending/Downloads/goaltending_pathway_e.pdf#page=3) motivates tracking depth, squareness and post recovery. Separate goalie overlap from screening before changing saves. These sources do not prescribe the simulation's numerical thresholds.
