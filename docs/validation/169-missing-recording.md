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
Windows restarts remain unchecked. The issue remains open for overtime,
shootouts and live coaching feedback.
