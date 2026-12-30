# Routine live changes in Blue Line Live 0.20.0 (#218)

Based on 68243b4. All eight files in frozen/live-0.19.0 match that commit after normalizing import paths, adapter export name and line endings. No old fixture edits. Contract 2 and the viewer stay unchanged.

## Boundary

Use the [bench and substitution references in the initial audit](218-replay-realism.md). With five healthy skaters and a goalie on each side, deploy keeps the existing lineup selection and queues the selected group. One skater per club approaches their slot's gate with ordinary skating, contact, fatigue and ice time. Only after the puck interactions of that tick can exchange replace them. They must be within five feet of that gate on the boards at y = -42.5, moving toward the boards or stopped, clear of the puck, up and free to act. This test is stricter than measuring to the closest point on the bench. The new skater enters at the same x and y = -41. The retiring player is off the active list and continues in the existing leaving animation.

A carrier or pass target interrupts the route. Whistles, period ends, roster eligibility changes, new lines and goalie pulls invalidate pending changes. The eight-second limit abandons the approach without forcing a replacement. The coach still selects the next line at request time. Individual ice time follows actual membership, while aggregate line time still follows the selected line. An interrupted sequence can leave a mixed unit. Check line shares and shift lengths before broader rollout.

Seed 7001 Carry in, t = 216.0. The old engine replaces p709, p703 and p711 immediately. In the new game they remain active. At t = 221.2 p703 gives way to p704 at the home bench. tests/js/benchChange.test.cjs checks the approach frame by frame and covers interruptions. The historical rush comparison uses the old deployment through the setup tick to preserve its inputs.

## Windows Node 24.4.0

Run node scripts/replay-audit-218.mjs --prior and then without the flag. League 100, seeds 7001-7003, both adapts off, home Carry in and Dump and chase. Games diverge after the first decision. The gate metric measures distance to the assigned gate for each player. The older board-only measure ignores x.

| Six games | 0.19.0 | 0.20.0 |
| --- | ---: | ---: |
| Live 5v5 group replacements | 2,921 | 2,307 |
| Departures over five feet from boards / assigned gate | 2,910 / 2,921 | 0 / 0 |
| Maximum distance to gate in feet | 138.5541 | 4.9997 or less |
| Entrants outside five feet of own gate | 1 | 0 |
| Mean / maximum approach seconds | 0 / 0 | 3.45 / 7.9 |
| Departing player-frames / maximum seconds per departure | 95,630 / 6 | 2,307 / 0.1 |
| Departing player-frames beyond five feet of gate | 95,417 | 0 |
| Running team-frames with more than six bodies / total | 42,279 / 438,000 | 5,895 / 448,860 |
| Peak bodies per side across all situations | 11 | 11 |
| Active count above or below expected / inactive carriers / pose mismatches | 0 / 0 / 0 | 0 / 0 / 0 |
| Running frames in OT / with penalties / with empty net | 3,000 / 37,103 / 4,172 | 8,430 / 27,584 / 1,849 |
| Home dumps under Carry in / Dump and chase | 53 of 246 / 109 of 228 | 50 of 235 / 122 of 256 |

No carrier losses at measured swaps or active retiring players. Both versions reproduced all six reports, events, states, frames and sampled subframes through archive, verify and MatchController Instant. With league 100, schedule indices 0-127, seed 7001 plus index, default tactics and adaptation, no commands, registry result yielded 763 to 753 goals (5.96 to 5.88 per game including shootout decisions) and 7,278 to 7,410 shots (56.86 to 57.89). This is a tuning sample.

The original iceTime test passed the share target but failed final energy over 12 seed pairs (670.3 versus 614.2 total energy despite 17,871.6 versus 14,365.2 seconds played). Final energy depends on the last shift and OT recovery. Expanded to seeds 50-97, keeping the same share and fatigue thresholds and directly asserting extra ice time. More versus default averaged 24.82 versus 19.76 minutes and 49.71 versus 53.96 final energy. No energy tuning.

## Native and remaining work

A temporary hidden 1024x768 Electron 45.8.2 check based on tests/electron/extraTime.cjs compared fresh watched and quick reports and common events (quick games omit passes). The watched archives reopened from isolated IndexedDB through Continue, score, Watch the game, 20:00 and Back. No renderer errors. Score focus returned on one of two runs. Both games finished in regulation (1-3 and 0-7) versus Node 3-2 OT and 5-4 SO on the new fixture inputs. Keep #169 open. No full visual pacing review, native extra-time proof or cross-runtime compatibility claim.

Whistle deployments, special teams, short-handed goalie changes, box returns, injury replacements and reduced-strength OT still use the old deployment paths. Bodies include departing skaters. An earlier candidate exposed 78 misclassified frames when the away goalie was pulled short-handed in 7003 Dump. Those frames did not recur after the direction guard changed the game. The inference problem remains. Coordinate explicit active membership with the viewer owner before changing the contract. Next isolate non-routine changes and test the full transition through the next faceoff. Keep #218 open.
