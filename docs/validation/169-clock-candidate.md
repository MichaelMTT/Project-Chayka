# Clock-only lab candidate for #169

This branch adds no engine registry entries. It runs the unmodified historical
0.35.0 dependencies with a private subclass under 0.36.0-lab.clock.2. The
full-game injection has a distinct .fixture suffix. Its synthetic penalty must
never be used as a live engine. The wrapper checks the baseline source pin and
fails closed on drift. Keep 0.35.0 and its transitive source frozen before
any production version change. These tests alone do not provide that future
registry migration.

## What changed

A final-tick whistle returns from play before the existing horn. Waiting for
alignment resumes the old period with a draw at zero, then spends one extra
tick before the buzzer clamps the clock. End that period immediately after the
whistle. A delayed penalty still waiting at the ordinary horn must also be
served in the expiring period. Otherwise it can be recorded at the start of
the next period, displacing the centre draw. The clock change adds no skills
and makes no changes to manual pull or goal adjudication.

## Reproduction

Run node --test tests/js/clockBoundary169.test.cjs tests/js/realism169.test.cjs
tests/js/realismSituations169.test.cjs and node scripts/clockNative169.mjs.
The native check uses a disposable Electron profile, the actual controller and
Rink canvas with a small test header. Its sandboxed renderer independently runs
the fixture, seeks five distinct moments and goes back to the horn. Compare
motion, identities, active count, carrier, event, score, strength and penalties
with direct output. Images go to a unique system temporary directory.

The directed setup is necessary. A screen of 450 stock base lineup games
(seeds 871000–871449) found no zero-clock faceoff. This does not measure
occurrence across other lineups. For the full game we inject a synthetic
cross-check once at period two's final check in seed 871000. The whistle,
two-minute penalty and period end coincide at elapsed 2654.7 seconds. Period
three opens at 2654.8 with a 4v5 draw at 2656.0. Eleven active bodies include
both goalies. Outgoing skaters in the motion list are excluded from this count.
No player gets additional intermission ice time. All three regulation periods
have 12,000 running ticks. Watched and headless reports agree after excluding
routine passes. Two directed transitions also verify a tied game begins
regular-season OT 3v4 or playoff OT 4v5 with the full minor remaining.

An ordinary unchanged game, a regulation final, and an earlier stoppage are
controls. Before adoption test concurrent calls, cancelled delayed minors on
goals, complex penalty queues, shootout entry, multi-OT, saved career playback
and migration. No release or default change is authorized by these checks.
