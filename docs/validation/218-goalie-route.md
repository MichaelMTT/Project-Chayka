# Live goalie exchanges in 0.27.0 (#218)

This version follows the 0.25.0 membership fix. 0.26.0 remains reserved for the separate defensive experiment. The nine frozen 0.25 sources match 93b0e2d8 after relocating imports, renaming the exported adapter and normalizing line endings. Older engines and recordings are unchanged.

## Timing and authority

[NHL 2025–26 rules](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf) 71.1 and 74.1 require proximity to the bench and separation from play before a live substitution. Rule 74.5 limits regular-season overtime returns. Rules 81.3–4 address icing and permit replacing a pulled goalie. The engine prevents early substitutions and omits enforcement of premature changes.

A request directs the outgoing goalie or extra attacker toward the club gate. During live play the outgoing player keeps membership and time on ice until within five feet of the boards at that gate, moving toward it or stopped, clear of the puck and available. No forced timeout. A carrier or pass target stays in play. An incoming goalie cannot save from the bench. Nine feet from goal centre is a simulation cutoff for normal shot coverage. The existing shot model resolves at release. Stoppages retain their own deployment timing. A goalie who is heading off does not handle an icing puck. The icing team cannot use the stoppage to begin a new pull, and regular-season OT returns wait for a whistle.

The contract remains at 2. The goalie substitution flag and change event track actual exchange. The command receipt can report next change or next whistle while an order is pending. The existing activeCount prefix, raw motion and trailing departure list continue to come from the same game state.

## Reproduce

Use Node 24. Run `node --test tests/js/goalieRoute.test.cjs tests/js/goalieMembership.test.cjs`, `node scripts/replay-audit-218.mjs` and `node tests/electron/runtimeMath.cjs`. The earlier 84-frame count regression now explicitly runs archived 0.25 against archived 0.24. Current tests check the active prefix, unique IDs, slot count, exact motion, puck carrier, command timing and bench distances.

League seed 100, schedule index zero, home Dump and chase and adaptation off. In 0.25 seed 7001 the away club was short-handed at tick 40420. The extra skater entered with the goalie over 75 feet from the gate. In 0.27 the goalie skates out as an active player until tick 40466, when the fifth skater enters. A return requested at 40480 completes at 40514. Reversing at 40435 instead keeps the original goalie active without adding a skater. Seed 7006 covers the home gate and a whistle return. Additional checks cover icing, traffic, incoming passes and regular-season overtime.

Six fresh and reopened games produced 219,000 live frames and 2,574 routine skater exchanges. The audit saw zero inactive carriers, illegal counts, short-handed mismatches, classification mismatches or invalid entries. Runtime parity compares quick and watched reports and the full state, events and raw frame digests through Node, Electron main and the bundled renderer with a temporary profile.

## Calibration limits

Run the runtime-math-sample.mjs methodology on league 100, first 256 fixtures, seeds 7001–7256, interleaving 0.25 and 0.27. Subtract the shootout tiebreaker from goals and include overtime. Shots/game went from 58.547 to 58.574 (paired difference +0.027, SE 0.115), goals from 6.348 to 6.375 (+0.027, SE 0.043), PP from 320/1441 (22.21%) to 315/1436 (21.94%) and PK from 77.79% to 78.06%. Both samples exceed the 54–58 shot and 5.9–6.2 goal bands. This is a timing correction. It does not resolve prior progressed-season calibration or validate every stoppage, manual bench strategy or visual animation. No goalie ratings or shot probabilities were tuned.
