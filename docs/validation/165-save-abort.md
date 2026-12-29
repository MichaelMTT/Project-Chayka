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
a whole-app crash, power loss or actual disk exhaustion. Windows, the
keyboard-only offseason and sorted list context remain unchecked.
