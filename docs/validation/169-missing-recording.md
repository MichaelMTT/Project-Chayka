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
and the replay guard correctly refused both mismatches. Cause unknown.
No evidence here of a failure between two normal saves on the same runtime.
Keep #169 open for this discrepancy, live coaching feedback and further
Windows checks. Full replay playback to the end was outside this pass.
