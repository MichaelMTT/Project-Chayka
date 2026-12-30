# Active replay membership in 0.25.0 (#218)

The 0.24.0 archive matches main 8d3a853 in all nine source files after accounting for import relocation, registry export and line endings. No older recordings were changed.

Run node --test tests/js/goalieMembership.test.cjs tests/js/gameDrawing.test.cjs. League 100, first game, seed 7001, adaptation off, home Dump and chase. Away had four regular skater slots plus an extra attacker. The previous decoder treated the next away body as a sixth active player.

| Ticks (inclusive) | Departing player | 0.24 errors | 0.25 errors |
| --- | --- | ---: | ---: |
| 40420–40464 | Goalie p894 | 45 | 0 |
| 40705–40743 | Skater p876 | 39 | 0 |

Across ticks 40419–40744 the frame contents matched exactly after removing the active count, including every motion value. An independent controller check also retained six genuinely active skaters and two departures after a full-strength away pull at 1.9 s.

Run node scripts/replay-audit-218.mjs. Seeds 7001–7003 with Carry in and Dump and chase produced 219,000 running frames and 2,576 routine changes. Zero classification, active strength or carrier errors. All six archived games reopened with matching reports, states, events, frames and sampled subframes. Node, Electron main and the bundled renderer matched all six fingerprints and reopened in tests/electron/runtimeMath.cjs.

The first 64 league 100 fixtures with default adaptation and seeds 7001–7064 returned identical quick reports excluding engine identification, with 387 goals including shootout decisions and 3,818 shots on both versions. The change records existing membership. Physical timing of extra attacker entry and goalie return is unchanged and remains separate work.
