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
shootouts, persisted viewer preferences, recovery from failed writes, backup
restoration and a keyboard-only offseason remain outside this check.
