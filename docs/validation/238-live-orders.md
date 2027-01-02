# Editable live rewind, immutable recording

Base ff0d5ded, unchanged span8. The live controller rebuilds the session with
commands strictly earlier than the displayed frontier. The adapter mistook
that accepted prefix for a locked recording. Now it snapshots the prefix
and allows appending once the simulation has passed its last tick. Current-tick
orders remain in controller order. Only accepted orders are persisted. The
archive still opens through the separate bound playback adapter, never the
live runner. No registry or engine change.

Run node scripts/sprintBuild238.mjs --span then node scripts/liveOrders238.mjs.
To reproduce the original failure run that script with --before against
the original adapter. On both paths a pull at 19:54 followed by restore
at 19:49 or Line 2 at 19:56 followed by timeout at 18:51 caused the
original read-only error on the second order. Both now pass including a
rejection, a same-tick accepted order and a digest-checked round trip.
Also run node scripts/close238/spanOpening.mjs for opening-frame recovery.

For isolated native regression only, node scripts/buildCareer238.mjs --span
--orders-qa and electron scripts/nativeOrders238.cjs. The extra flag gives
the disposable harness access to the store for game opening, clock control
and save/reload. The harness uses actual coaching controls and checks the
state and recorded effects, reloads the renderer and verifies read-only
replay and the digest. No production profile, manual playback timing,
packaged executable or season balance is tested by this script.

Four 32-club generated fixtures passed. 1024x768 goalie/line digests
1:71d881ed74f7d3b9 and 1:6660250212a43545. 1920x1080 goalie/line digests
1:c08030d0089a9a2a and 1:d764f213f176a49c. Line deployment and timeout
occur at legal changes and stoppages, so exact effect times vary with seed.
Separate browser storage partitions avoid Continue selecting another fixture.
