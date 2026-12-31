// Project Chayka. The game is one page and its workers: no service, network, save file or other game.
const { app, BrowserWindow, dialog, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const art = require("./chayka-art.cjs");
const root = path.resolve(__dirname, "../..");
const page = path.join(root, "dist/franchise/franchise.html");
const flag = (name) => process.argv.includes("--" + name);

const test = flag("smoke");
// Read the packaged identity before taking the profile lock or starting the updater.
const privateTest = app.isPackaged && require("../../package.json").chaykaPrivate === true;
app.setPath(
  "userData",
  test
    ? fs.mkdtempSync(path.join(app.getPath("temp"), "chayka-smoke-"))
    : path.join(
        app.getPath("appData"),
        privateTest ? "Project Chayka Private Test" : "Project Chayka",
      ),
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
      answer({ cancel: !/^(file|blob|data|devtools|chayka-art):/.test(d.url) }),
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
        preload: path.join(__dirname, "chayka-preload.cjs"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: !test,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    try {
      if (test) require("./chayka-smoke.cjs").makeArt(app.getPath("userData"));
      art.start(win);
      if (app.isPackaged && !privateTest)
        require("./chayka-update.cjs").start(win, require("electron"));
      else require("electron").ipcMain.handle("beta:action", () => null);
      await win.loadFile(page);
      if (test) await require("./chayka-smoke.cjs").play(win);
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
