# Windows replay divergence, #169 and #218

Diagnostic only. Parent 8290ff5903bbf63c29b89e18533d5a0db88b61f0, tree 2c2e318bc4325cbd81dba0e49ab7e22feba81cac. One fixture, tests/fixtures/engine/blue-line-live-0.21.0-overtime.json. Use the stored setup and empty log unchanged, with engineFor(engine).result and a separate open followed by advance(Infinity) and report. Both processes load the same source modules. Electron main uses an isolated profile. No renderer bundle or packaging step in this check.

## Inputs before play

Node 24.4.0 (V8 13.6.233.10-node.17) and Electron 45.8.2 (Node 24.24.0, V8 15.6.75.113-electron.c7ba4130c1049e77) agree. Engine blue-line-live 0.21.0, match 2026-13-har-ash, seed 2775508960. LiveMatch mixes matchId into the seed with Math.imul, yielding 3445182234 on both. rules.mts random uses unsigned 32-bit addition, shifts and integer multiplication.

SHA-256 of JSON.stringify([engine,setup,log]) is b246942babfd1cc20629290137cf54a29963d6bf03bd73c59f8be1f80316fd73 on both. Matching SHA-256 prefixes for the opened setup, both player arrays, rules plus team settings excluding players, empty command log and initial LiveMatch.state() are 7a96370aabce1244, b6cfc6a5384ba2db, 24e2e4c5d81a43f9, 4f53cda18c2baa0c and 4ca7c114c3fbbcf5.

## First differences

- Counting sin, cos, atan2 and exp calls during run, call 27 at tick 24 is Math.sin(20.712) at live.mts:2858. Node returns 0.9577713966137433 and Electron 0.9577713966137434. A second difference is sin(2.246) at tick 42. The first differing sampled pre-step motion snapshot at callback 43 has p36 target y -2.5821541035109203 versus -2.58215410351092. These are observed differences, not proof that any one call determines the score.
- First unequal frame at t=65.5 has only puck.z different, 0.5945158603819154 versus 0.5945158603819153. First unequal state at t=65.7. Event 22 is the same saved one-timer, differing only in xG (0.0792554377770396 versus 0.07925543777703958).
- Compare the first 4,565 draws by tick and first two caller locations. At tick 4682, p53's nearest opponent p108 is 11.260463059110506 versus 11.1935534255675 feet away. Pressure (13 - distance) / 9 is 0.19328188232105484 versus 0.20071628604805547. Only Node takes the press < 0.2 RNG check at live.mts:1779. Draw 4,556 goes there versus look at line 2169. The first different draw timing is draw 4,564 (same value 0.9917488219216466 at ticks 4682 versus 4685). Total draws 43,405 versus 42,577.

## Output and control

Quick and watched digest match within each process. SHA prefixes below use JSON.stringify of watched event and state arrays, [score,finish], and the array of full SHA-256 hex strings of JSON.stringify(frame) in order.

| Runtime | Finish | Replay digest | Score | Events | States | Frames |
| --- | --- | --- | --- | --- | --- | --- |
| Node | 3-2 OT | 1:10477ebef6fe3f90 | 3edca9a24770d8ca | a419de919d84e530 | 937f006873edd1df | 5af1239f9ab0d6b2 |
| Electron | 2-1 REG | 1:90646adf50cab705 | a5c15b081cb35926 | f07f6da8adcc0a75 | f792d53a29084147 | 939129346f2350d2 |

A temporary diagnostic process recorded Node math results by function and exact argument tuple. Replaying in Electron with Node sin/cos values for matching inputs restored score, replay digest and frames, but raw event and state prefixes still differed (b62bd225b191bf71 and 961cbb350e513c13). Including atan2 and exp restored all five comparisons. This isolates runtime math for this fixture. It does not establish that both additional functions are individually necessary.

Next evaluate deterministic math in a new version with paired Node, Electron main and bundled renderer golden runs. Keep historical engines and digest guards intact. Avoid changing the pressure threshold to chase one branch. This evidence does not establish a general historical replay repair.
