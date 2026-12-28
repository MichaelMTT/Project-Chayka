---
name: chayka-engine-development
description: Use when changing how matches are simulated: src/renderer/engine/live.mts, the engine contract, workers or frozen engines.
---

# Engine development

Read `docs/ENGINE_API.md` first.

1. **Freeze before you change.** Copy the released engine to `src/renderer/sim/engine/frozen/live-<version>`, add it to `known` in `src/renderer/sim/engine/registry.mts`, then raise the version in `src/renderer/sim/engine/liveEngine.mts`. Frozen files must not change, not even in layout. `.prettierignore` covers them.
2. New fields in `src/renderer/sim/engine/contract.mts` are optional, and leaving one out plays exactly as before.
3. Randomness comes only from the match seed. No `Math.random`, no clock.
4. Run `node --test tests/js/liveEngine.test.cjs tests/js/recordings.test.cjs tests/js/frontendEngine.test.cjs`.
5. Positions are in `shape.mts`, the gains and costs of systems in `systems.mts`. After a change there run `scripts/motionlab.mjs`, `scripts/shapelab.mjs` and `scripts/effects.mjs`. Fewer turns or overlaps can mean worse positions, so read all three.
6. Then use the simulation-calibration skill. A change that is right for one play can still move league totals.
