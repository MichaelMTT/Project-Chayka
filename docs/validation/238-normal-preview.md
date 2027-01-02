# Normal draw preview integration

This follows aeef41a. No on-ice rule or stock archive format change.
Use a new disposable career only. Programmatic opt-in is the exact
League.previewEngine object below, retained on save. A missing field uses
the default engine. Any other requested version fails closed.

    { "id": "blue-line-live", "version": "0.36.0-lab.draw204-9c1b65ecd851b8d9" }

The normal renderer loads the preview adapter on demand. The normal game
worker also knows this exact id. Preview jobs must return the worker's
input binding. Without that receipt the calendar refuses to file the game.
Watch keeps the career session in a weak map so reconstruction and later
orders preserve the original packet. A new preview archive binds the
accepted tape, setup, 42-key skill envelope and result. The envelope alone
is gzip encoded. Compression and hashes do not provide confidentiality.
Keep archives private. The controller receives the stripped setup only.

Reopen selects by the recorded version, independent of the current career
choice. It checks the career result, restores the packet, verifies binding
and game digest, then opens an immutable controller. Missing original
inputs in older broken preview recordings cannot be repaired by regenerating
player estimates. Existing stock archives continue through the stock reader.

Analytics explicitly accept the draw version for alternating ends, 0.12
goalie danger, and the stock carry/pass crossing versus dump-release split.
Do not equate the split with retained possession. Missing inputs stay unknown.

## Reproduction

- Run npm run check and tsc -p candidates/draw204.
- Run node --test tests/js/normalDraw238.test.cjs tests/js/installedDraw238.test.cjs.
- Run node scripts/buildNormal238.mjs then electron scripts/nativeNormal238.cjs.
  The only Vite instrumentation exposes store actions to the disposable
  test renderer. It does not inject any candidate mechanics or analytics.
  Run both coaching sequences at 1024x768 and 1920x1080, restart the renderer,
  click Stats, Game analysis and Watch the game, verify digest and command
  refusal. Reload again and simulate a subsequent game through moveOn and
  the normal pool, then verify replay. No packaged application involved.
- For comparison only, run node scripts/sprintBuild238.mjs --draw204 then
  node scripts/checkDraw238.mjs and node scripts/registeredParity238.mjs.
  The installed application does not require this generated reference.
