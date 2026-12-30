# Interrupted career save (#165, #177)

Tested on Linux with Electron 45.8.2, starting at f1fa76c.
Run `npm run build:game`, then
`node node_modules/electron/cli.js tests/electron/saveAbort.cjs --ozone-platform=headless --disable-gpu`.

1. Seed a temporary Electron profile with the eight-club seed 5 short
   bracket. Continue and Save. Verify the April 18, 2027 career and its
   calendar backup contain identical league data.
2. In Calendar advance one day. The test lets the real April 19 career
   put request succeed, then aborts its IndexedDB transaction before
   commit. The one-shot hook restores the original put method.
3. Check the alert. Before the fix it ended with “null”. The regression
   failed on this text. After rebuilding, the alert explained that the
   storage transaction was interrupted and advised exporting from Settings.
4. Compare the full serialized career and backup stores before and after
   the abort, after reloading and after Continue reaches Home. All matched.
   Earlier copies listed one backup. No renderer console errors.

The two backup policy tests passed. This pass covers an explicit abort
in a running renderer. It does not simulate a process crash or full disk.

## Renderer interruption and older-copy restore

Starting at 524db2e, rebuild and run
`node node_modules/electron/cli.js tests/electron/saveRestart.cjs --ozone-platform=headless --disable-gpu`
on Linux. Electron 45.8.2 prints an expected fatal message when the
test deliberately crashes its disposable renderer.

1. Save April 18 and advance one day. Wait for the April 19 career
   transaction to commit. Keep the April 18 automatic backup.
2. Advance to April 20. After the career put succeeds, queue count
   requests to keep its transaction open and force the renderer to
   crash. Wait for render-process-gone and load the app again. The
   serialized career and backup stores matched the pre-crash snapshot
   both before Continue and after reopening and saving April 19.
3. From Earlier copies choose Go back to this and confirm Go back.
   Abort the safety copy write before commit. Before the fix, the app
   replaced April 19 without warning. After the fix, the alert explained
   that restore stopped because the current career could not be backed
   up. Both stores stayed unchanged.
4. Retry without the fault. April 18 reopened, including after reload
   and Continue. The safety copy matched the complete April 19 career.
   Replace only the temporary current record with its ID and reopen.
   Damaged career still offered the safety copy and recovered April 19.

Both Electron checks, both backup policy tests and TypeScript passed.
The main process stayed running. This does not establish behavior under
a whole-app crash, power loss or actual disk exhaustion.

## Sorted list after reopening a career

On a31d34e, build the game and run
`node node_modules/electron/cli.js tests/electron/sortedBack.cjs --ozone-platform=headless --disable-gpu`.
Linux Electron 45.8.2 at 1024×768, temporary profile, seed 5 with 16
clubs, eight playoff places and 60 games. Advance ten days with the
quick engine to October 17, 2026. Save, reload and Continue.

In League → Statistics filter to Wings, sort Player ascending and
go to page 2 of 3 (128 rows total). Open row 35, Mason Sinclair,
and go Back. All 50 rows on that page retained their order and
contents. The filter, page, sort direction, highlighted row and
686-pixel vertical scroll offset matched. The original button had
focus, passed a center-point hit test and reopened the same player
on Space without refocusing. No renderer console errors.

The test sets the filter and initial focus programmatically. It uses
Space for sorting, paging, opening the player and going Back. This
checks navigation within a reopened career. It does not require
transient list settings to survive an app restart.

## Keyboard-only offseason after restoring an earlier copy

On 3d7c723, build the game and run
`node node_modules/electron/cli.js tests/electron/keyboardSummer.cjs --ozone-platform=headless --disable-gpu`.
Linux Electron 45.8.2 at 1024×768. Advance the eight-club seed 5
short bracket with the quick engine to May 1, 2027 and seed a temporary
profile. After setup the test reloads the renderer at the checkpoints
below and reads committed dates and phases from IndexedDB. All game
actions use keyboard input without scripted focus or clicks.

1. Tab to Continue and press Space. Save, then use Down on Advance the
   calendar to reach May 2. Reload. Open Earlier copies and Go back to
   this. Cancel has focus. Shift+Tab then Space confirms Go back.
   Check the restoration notice and May 1 save.
2. Use End on Advance the calendar to reach June 26. The lottery
   focused Show pick 4. Shift+Tab to Show all, Space, then Space on
   Continue. Tab to Open Draft and then Finish the draft. Cancel
   again had focus. Shift+Tab and Space let the assistant complete
   all 56 picks.
3. Use End on Advance the calendar at each stop. Free agency opened
   July 1, with stops July 8, July 14 and September 19. Camp began
   September 20. The regular season began October 7. Focus fell to
   BODY on phase transitions and to a heading at intermediate stops.
   Tab navigation remained usable.
4. On opening day, forward Tab passed 110 controls without reaching
   Save. Two reverse tabs reached it. Space saved the career. Reload
   and Continue reopened Home with October 7, 2027 still committed.

No renderer console errors or calendar alerts. This covers the
assistant draft path and calendar progression, without manual picks
or contract negotiations. Native Windows remains unchecked.

## Windows recovery checks at 72c650754b926c386d13f912507b07f3d5ab6d11

Windows 10.0.26300, Electron 45.8.2, Vite renderer, disposable profiles only. The Windows harness used hidden windows for the four Electron scenarios above. A separate child process exercised an interrupted app exit.

| Scenario | Observed result |
|---|---|
| saveAbort | An explicit transaction abort on April 19 showed the interrupted-storage warning. The committed April 18 career and backup reopened intact. |
| saveRestart | A renderer crash during the April 20 write left April 19 committed. Restore stopped on a failed safety write, then recovered April 18 and retained April 19. A damaged record recovered from its safety copy. |
| Whole app | Start with the saveRestart fixture. After the April 19 commit, write the serialized career and backup stores to the disposable profile. Hold the next transaction open by issuing successive count requests after the April 20 put succeeds. Signal the parent and terminate only its dedicated Electron child. Open the same profile in a new process. Both stores matched the checkpoint before Continue and after Continue and Save. |
| keyboardSummer | Restored an earlier copy and used keyboard input through the assistant draft, free agency and camp. Saved and reopened October 7, 2027. |
| sortedBack | At 1024×768, Wings, Player ascending, page 2 of 3 with 127 results. All 50 rows matched on return. The highlighted Mathieu Desrosiers button kept focus, hit target and 735 px scroll offset. Mouse reopen also passed. |

A hidden window initially lacked document focus, so the row did not highlight. For this run enable Chromium focus emulation on the disposable window and wait for the navigation frame to move focus to Back and then back to the visible highlighted row. Retain the original assertions. The fixed delay alone was unreliable in the hidden window.

These simulated interruptions cover the requested disposable-career cases. Physical power loss, actual disk exhaustion and a visible installed-game session were outside this run.
