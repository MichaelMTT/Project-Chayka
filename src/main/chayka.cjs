// Project Chayka. The game is one page and its workers: no service, network, save file or other game.
const { app, BrowserWindow, dialog, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "../..");
const page = path.join(root, "dist/franchise/franchise.html");
const flag = (name) => process.argv.includes("--" + name);

const test = flag("smoke");
app.setPath(
  "userData",
  test
    ? fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-smoke-"))
    : path.join(app.getPath("appData"), "Project Chayka"),
);
// Two windows on one career would overwrite each other's changes.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  let win;
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(async () => {
    // Nothing in the game needs the network or a device, so both are refused.
    session.defaultSession.setPermissionRequestHandler((_, name, answer) =>
      answer(name === "fullscreen" || name === "persistent-storage"),
    );
    session.defaultSession.webRequest.onBeforeRequest((d, answer) =>
      answer({ cancel: !/^(file|blob|data|devtools):/.test(d.url) }),
    );
    win = new BrowserWindow({
      width: 1440,
      height: 940,
      minWidth: 940,
      minHeight: 640,
      show: !test,
      title: "Project Chayka",
      backgroundColor: "#090909",
      autoHideMenuBar: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: !test,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    try {
      await win.loadFile(page);
      if (test) await require("./chayka-smoke.cjs")(win);
    } catch (e) {
      if (test) {
        console.error(e);
        app.exit(1);
      } else {
        dialog.showErrorBox("Project Chayka could not start", String(e?.message ?? e));
        app.quit();
      }
    }
  });
}
