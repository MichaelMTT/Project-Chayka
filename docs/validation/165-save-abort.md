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
Windows, restoring an older backup, completing an offseason by keyboard
and checking sorted list context remain unverified.
