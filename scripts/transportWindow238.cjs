const { app, BrowserWindow } = require("electron");
const path = require("node:path");
app
  .whenReady()
  .then(async () => {
    const w = new BrowserWindow({
      show: false,
      webPreferences: {
        backgroundThrottling: false,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    w.webContents.on("console-message", (e) => console.log(e.message));
    await w.loadFile(path.join(process.argv.at(-2), "index.html"));
    console.log(
      process.argv.at(-1),
      await w.webContents.executeJavaScript(
        "window.run(" + JSON.stringify(process.argv.at(-1)) + ")",
      ),
    );
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
