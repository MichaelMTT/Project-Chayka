const { app, BrowserWindow } = require("electron"),
  { join } = require("node:path"),
  assert = require("node:assert/strict");
const dir = process.argv.at(-1);
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      width: 1200,
      height: 740,
      webPreferences: { backgroundThrottling: false, sandbox: true },
    });
    w.webContents.on("console-message", (e) => console.log(e.message));
    const js = (code) => w.webContents.executeJavaScript(code);
    await w.loadFile(join(dir, "index.html"));
    for (let i = 0; i < 150; i++) {
      const fault = await js("window.problem");
      if (fault) throw Error(fault);
      if (await js("window.ready")) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    for (const [i, { time, expected }] of require(join(dir, "checks.json")).entries()) {
      const frame = await js("window.seek(" + time + ").catch(e=>e.stack)");
      if (typeof frame === "string") throw Error(frame);
      assert.deepEqual(frame, expected);
      console.log(i, time, frame.period, frame.clock, frame.event, frame.activeCount);
      require("node:fs").writeFileSync(
        join(dir, i + ".png"),
        (await w.webContents.capturePage()).toPNG(),
      );
    }
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
