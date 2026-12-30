# Stoppage departures in 0.22.0 (#218)

Candidate based on 83921dd5542a7a198702ce065732b550f9c84a48. Eight frozen 0.21.0 sources match after adapter export, import path and newline normalization. Old fixtures, contract 2, goalie decisions and viewer unchanged.

## Stoppage rule

Line changes at a whistle allow the new unit to line up while skaters leave. The [live substitution distance](218-replay-realism.md) is a separate test. During a stoppage, keep each retiring skater in motion until a frame places them within 2.5 feet of their own door on the boards. This distance is a simulation choice. An ordinary skater heads for the bench, a non-ejected player serving a penalty for the opposite boards at x = +/-6. The puck drop waits for skater exits even beyond the lineup grace period. Neither the game clock nor penalty time runs during the wait. A box return starts with inward steering. Live skaters already at the five-foot threshold step off before another integration step can carry them back out.

The candidate uses effort 1 for whistle exits versus the parent's 0.9. Steering state can carry into later deployments. Check this and calibration before integration. Decisions and scores can diverge in new games. Original regression inputs use historical skate, wait and join during setup only. The stoppage test compares the original seed 7001 Carry in whistle at 31.2 s, including identical events and frame at the whistle, then checks p888 at the box and p716 at the bench. It also tests a late exit beyond six seconds and the return direction.

## Windows Node 24.4.0

Run node scripts/departures-218.mjs --prior and again without the flag. League 100, seeds 7001-7003, Carry in and Dump and chase, no adaptation. Counts are listed bodies in engine motion, not pixels or automatic penalties. The last frame can differ from the in-memory position on the tick a skater disappears. Completed exits exclude reactivations, period resets and unfinished departures.

| Six games | 0.21.0 | 0.22.0 |
| --- | ---: | ---: |
| Whistle departures last shown over five feet from gate / completed | 2,169 / 2,224 | 0 / 2,223 |
| Box departures last shown over five feet from door / completed | 33 / 33 | 0 / 32 |
| Longest completed whistle exit | 6 s | 6.9 s |
| Whistle or box departure frames after restart | 0 | 0 |
| Stopped team-frames above six bodies | 25,771 | 26,241 |
| Running team-frames above six bodies | 2,815 | 2,785 |
| Peak listed bodies per side | 11 | 11 |
| Regular one-frame handoffs | 2,520 | 2,584 |
| Box returns | 28 | 27 |
| Active count errors / inactive holders / pose mismatches | 0 / 0 / 0 | 0 / 0 / 0 |

Among running frames with over six bodies, departing player-frames by cause were routine 2,443 to 2,486, empty-net unit rotation 590 to 737, goalie 131 to 107, injury 58 to 19. Multiple departures can coincide. The new sample still has 20 empty-net unit exits, three goalie exits and one injury exit last shown beyond five feet. Whistle motion now lasts until arrival, which can increase stopped overlap.

The replay-audit-218.mjs check matched six reports, events, frames, states and sampled subframes after JSON reopen. Zero early routine swaps across 219,000 running frames, including 33,689 penalty frames, 3,000 OT frames and 1,507 empty-net frames. A separate trial exposed 45 goalie and 12 empty-net unit pose errors. The viewer can treat a departing away player as active when the away goalie is out and the club is short. The final sample does not resolve that inference issue. Coordinate an optional active prefix length on Frame with the viewer owner before implementing it. New readers could use the prefix when present and retain current inference for old frames.

## Calibration and native limits

League 100, default adaptation and tactics, match seed 7001 plus schedule index, registry result without commands. Goals include shootout decisions. Separate paired samples follow.

| Indices | Engine | Goals/game | Shots/game | PP | Implied PK |
| --- | --- | ---: | ---: | ---: | ---: |
| 0-255 | 0.21.0 | 6.09 | 58.54 | 294/1410 (20.85%) | 79.15% |
| 0-255 | 0.22.0 | 6.38 | 58.88 | 309/1423 (21.71%) | 78.29% |
| 256-511 | 0.21.0 | 6.27 | 58.62 | 318/1364 (23.31%) | 76.69% |
| 256-511 | 0.22.0 | 6.27 | 58.30 | 349/1477 (23.63%) | 76.37% |

Both candidates exceed the [shots ceiling](../SIMULATION_REALISM.md) in both samples. New goals exceed 6.2, and the second sample exceeds 22.5% PP on both engines. Hold for calibration review. No thresholds changed.

Electron 45.8.2, temporary isolated IndexedDB, hidden 1024x768 window, adapted extraTime.cjs. Watched and quick reports matched after accounting for omitted pass events and numbering. Fresh 3-1 regulation (3451884576), 4-5 OT (7007), 2-3 SO (7008) reopened through Continue, score, Watch the game, 20:00 and Back with matching summaries and no renderer errors. Only regulation restored score focus. Original fixture inputs produced Node 6-3 REG, 1-2 OT, 4-3 SO versus native 3-1 REG, 3-2 REG, 2-4 REG. OT and SO used alternate native seeds. No full visual pacing review. Keep #169 and #218 open.
