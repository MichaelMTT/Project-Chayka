# Replay baseline and next-version checklist (#169)

Run `node --test tests/js/realism169.test.cjs`. The 14 moments and frame observations come from the project's synthetic #169 audit at 59e1bcdb. They use one existing fictional lineup pair, fixed tactics, no injuries, no bench adaptation and an empty command tape. Two moments share a game. The reader pins blue-line-live 0.35.0 through the registry. There is no dependency on a career, external service or current roster.

Each SHA-256 covers every watched frame's time, period, clock, carrier, on-ice IDs, puck coordinates and packed motion bytes, followed by the watched events and final score. This checks a whole game, without claiming to hash every field. The test also checks the moment's game-specific observation. Watched sessions include routine pass events. Only the comparison with headless result removes those events from the watched report. Measure passing from watched sessions. A separate test serializes accepted coaching commands with their time and side, excludes a rejected timeout and compares reconstructed playback and the normalized headless report.

## Historical compatibility gate

- [ ] Preserve the exact 0.35.0 implementation and its dependencies under its existing registry key before changing live behavior. Give new behavior a distinct version.
- [ ] Replay the existing archive suite and all 14 fingerprints unchanged. Compare stepped and continuous playback and a nonempty accepted tape. Investigate mismatches before proceeding. Do not refresh the baseline to make a new engine pass.
- [ ] Open a disposable prior-version career, play its old recording, advance, save and reopen. Check engine selection by recording, setup, command order, final score, timeouts and goalie changes.
- [ ] Check the native viewer through Continue, game result, Watch the game and timeline seek. Compare period, clock, strength, score, carrier and active players with watched output and reconstructed recording over five seconds. Check keyboard navigation, small and regular windows, playoff return and preferences after restart.

## Separate gameplay acceptance for a future version

The following examples are undesirable historical behavior. They pin old recordings only. Evaluate new decisions separately over paired seeds and multiple lineups.

- Rush, seed 7019, tick 1404, P1 18:13. All five defending skaters trail the carrier at entry. Measure goal-side positioning per carried entry and speed mismatch with controlled starting gaps.
- Penalty kill, seed 7011, tick 20302, P2 11:05. The shorthanded sequence stays deep for 41 seconds. The observer permits loose pucks and measures support relative to the ten-second frame. Distinguish supported attacks from unsupported holds and available clearances.
- Count unsafe changes and long shifts by strength. In overtime compare open lanes against closing pressure and tired support. Count opportunities before comparing decisions.
- Validate a single attribute at a time with matched lineups, score state and commands. Separate release from reception, speed from acceleration and repeated effort from top speed. Check entry rates together with shots per entry, scoring and goalie outcomes. No direct role-score bonuses.
