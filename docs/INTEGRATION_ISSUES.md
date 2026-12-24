# Integration issues

## Settled

- **Goals arrive twice.** Engine 0.2.0 sends a `shot` with outcome `goal` and expected goals, then a `goal` without them. The stand-in sends one `goal` with both. `isShot` in `analytics/derive.mts` counts one attempt in either case. The contract should name one form.
- **Strength text.** The engine writes "5v5" and the interface shows "5 on 5". `skaters` converts it.
- **Command order.** The engine needs the log oldest first. The controller returned it newest first, which broke replays with two or more commands. Fixed and tested.
- **Style order.** Building all pages together moved the 2.0.0 styles out of order. The franchise page now has its own build. The companion's main style sheet differs from the b6fb788 build by one unused `.sticky` rule, which Tailwind adds after finding the word in the new files.

## Open

- **Replays and engine versions.** A replay needs the version that played it. After an engine update, earlier games keep their score and box score line but cannot be watched. Adding the old engine to `known` in `engine/registry.mts` would solve it, as is done for the preview engine.
- **Tracked games run on the page.** Results run in workers, but a watched game does not. It was smooth on this PC. A slower PC may need a worker for tracking too.
- **Merging later.** `package.json`, `src/main/desktop.cjs` and the `build` script changed here. Codex added `simlab` and `test:engine`. The current merge had no conflicts.
- **Two careers.** The earlier `src/renderer/career` page and the franchise do not share saves. Decide which one the standalone product keeps.
- **Not modelled in the franchise.** Salary retention, arbitration, offer sheets, conditional picks and a separate affiliate schedule.
