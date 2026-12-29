# Missing playoff recording • #169 and #177

Tested main dfd0c87 on Linux, Electron 45.8.2, no artwork, headless with GPU disabled.
Run `npm run build:game`, then `npx --no-install electron tests/electron/missingRecording.cjs --ozone-platform=headless --disable-gpu`.
Use the eight-club seed 5 short bracket. Advance through Ashford's elimination
and store the career alone in an empty temporary profile. No real careers or archives are used.

Reload and Continue, focus Game 2 on Home, press Space, then focus Back and press Space.
Expected and observed at 1024×768, 1280×720, 1440×900 and 1920×1080
on April 22, 2027

- The saved ASH 2, CED 4 score remained available without a replay.
- The page explained the missing recording and disabled Watch the game.
- Back restored focus to the same Game 2 control. No renderer console errors.

All five tests in tests/js/replay.test.cjs also passed. No production changes.
This checks a missing archive only. Damaged recordings, live coaching, overtime,
shootouts, recovery from failed writes, backup
restoration and a keyboard-only offseason remain outside this check.

## #169 • Viewer preferences across process restarts

On 4531ab4 (renderer unchanged from dfd0c87), Linux Electron 45.8.2,
1024×768 without art, run after building the game

```sh
node tests/electron/viewerRestart.cjs --ozone-platform=headless --disable-gpu
node --test tests/js/viewerPreferences.test.cjs
```

Advance the seed 5 short bracket by one day. Continue and open Watch game
on April 19, 2027. Change the viewer controls, including Layers and Coach,
then quit Electron. A second process opens the same disposable profile
and enters the game again without writing any settings.

All six controls matched before and after restart. Speed was 1.75×, Show
was Key, camera was Follow puck, Player names and Pause at whistles were
on and Replay goals was off. No renderer errors. Both preference unit
tests passed. This covers a normal quit on Linux. Crash recovery and
Windows restarts remain unchecked. See below for overtime,
shootouts and remaining work.

## #169 • Overtime and shootout reports

Reproduced on d8c56b5, Linux Electron 45.8.2 at 1024×768 without art.
Run `npm run build:game` then `npx --no-install electron tests/electron/extraTime.cjs --ozone-platform=headless --disable-gpu`.
The seed 31 league uses two existing Blue Line Live 0.16.0 setups in separate
disposable profiles. No seed search or changes to stored fixtures.

- Overtime seed 2641904204. GRA 2, RID 3. One OT goal for RID and one Game winner label.
- Shootout seed 177956207. LAK 1, HAR 0. Scoreless through OT, one SO goal for LAK and one Shootout winner label.

Focus the Home score and press Space. Check period totals and the winner.
Open Moments, Box score and Summary. Start the replay, return at 20:00,
then go Back to Home. The summary stayed consistent. Before the fix,
the original score button had been unmounted and focus fell to BODY in
both cases. Back now finds the replacement by game ID. The new assertion
failed before the fix and both fixtures passed afterward without renderer
errors. Six targeted Node checks passed for the four 0.16.0 and 0.17.0
recordings, goals by period and Back navigation.

### Separate runtime discrepancy, unresolved

For the 0.17.0 overtime and shootout JSON fixtures, call
`engineFor(engine).result(setup, log)` from the engine registry with the
unchanged fixture inputs. Node 24.24.0 returned the expected 2–1 OT
(seed 3691604741) and 3–2 SO (419479348). Electron 45.8.2 main returned
3–0 REG and 8–2 REG respectively. With the Node results and archives
loaded into the built renderer, the summary retained the original scores
and the replay guard correctly refused both mismatches.

On f1fa76c, the Linux build reproduced this through Continue → Home score
→ Space. The summary showed the saved OT or SO result, explained the
different game and withheld Watch the game. Both runtimes reported Node
24.24.0, with V8 13.6.233.17-node.66 in standalone Node and
15.6.75.113-electron.c7ba4130c1049e77 in Electron.

A temporary probe traced math calls during simulation. The first observed
difference for OT was `Math.sin(54.704)`, −0.9627310422683448 in Node
and −0.9627310422683447 in Electron. For SO it was `Math.sin(23.069)`,
−0.880943087540218 and −0.8809430875402181 respectively. In Electron
running as Node, substituting Node's recorded values by argument for
both sine and cosine restored both scores and finishes. Substituting
either function alone failed. Each report still differed in 38 values,
including small expected-goals differences.

This isolates a source of divergence for these two fixtures only. It
does not establish failure between normal saves on one runtime or prove
full report parity. Cross-runtime reproducibility needs a decision on
versioned engine math and compatibility with existing recordings. The
probe changed no game code, fixture or saved score.

### Live coaching feedback on f1fa76c

Built with `npm run build:game` on Linux. In headless Electron 45.8.2
with GPU disabled, explicitly set the content size after load and verified
a 1024×768 DOM viewport. Use the seed 5 short bracket from
`tests/fixtures/shortBracket.cjs`, advance one day with the quick engine,
save the career in a temporary profile and reload.

1. Continue → Watch game → Coach → Goalie. Enable Pause at whistles,
   play until about P1 19:47 and pause during live play.
2. Focus Aiden Chartrand's Put in goal button and press Space. Miika
   Jokela remained in goal. The receipt read “Applies at the next whistle”.
   Focus stayed on the button and playback stayed paused.
3. Press Space again on that same button. The older request showed
   “Replaced by a newer change”. The newer one remained pending.
4. Focus Play and press Space. At the automatic pause Chartrand was in
   goal, Jokela was the backup and the latest receipt read “On the ice
   at P1 19:38”. The older receipt still showed replacement.

The receipt region used polite live announcements. Each status passed
a center-point hit test without scrolling. No renderer console errors.
Focus was set programmatically before keyboard activation. This did not
test screen reader speech or full Tab order. The targeted goalie test in
`tests/js/liveCoaching.test.cjs` also passed, including supersession of
two different line orders at controller level. The UI scenario repeated
one goalie order.

### Distinct line edits during live play

On 2c2b411, after `npm run build:game`, run
`node node_modules/electron/cli.js tests/electron/liveLines.cjs`.
On headless Linux append `--ozone-platform=headless --disable-gpu`.
This standalone test uses the same short bracket, a temporary profile
and a verified 1024×768 viewport. It sets focus and sends Space for
each swap, Send lines and resume. It scrolls the receipts into view
and checks each status at its center point.

In Electron 45.8.2, both edits went through at P1 19:49 while paused.
The first swapped left wings on lines 1 and 2 (Strand and Gagne).
The second swapped lines 1 and 3 (Gagne and Hietala). The latest
receipt showed “Applies at the next change” and the earlier one
showed “Replaced by a newer change”. At the first whistle (19:38)
Strand remained on line 1 and the change was still pending. At the
next pause (19:12) the receipt read “On the ice at P1 19:23” and
the on-ice panel showed Mason Gagne at left wing on line 3, as
specified only by the second edit. The older receipt still showed
replacement. No renderer console errors.

Line edits apply at the next line change, which can fall between
whistles. The targeted controller test also passed. Windows CI does
not invoke this standalone check. Native Windows validation and the
cross-runtime engine decision remain open under #169.
