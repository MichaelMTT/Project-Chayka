const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { request, download } = require("./github.cjs");
const current = require("../../package.json").version;
function select(releases, version = current) {
  const newer = (v) => {
    const a = v.split(".").map(Number),
      b = version.split(".").map(Number);
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return false;
  };
  for (const r of releases) {
    if (
      r.draft ||
      r.prerelease ||
      !/^v\d+\.\d+\.\d+$/.test(r.tag_name) ||
      !newer(r.tag_name.slice(1))
    )
      continue;
    const asset =
      Array.isArray(r.assets) &&
      r.assets.find((a) => a.name === "Blue-Line-Setup.exe");
    if (
      !asset ||
      !Number.isSafeInteger(asset.id) ||
      !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
      !Number.isSafeInteger(asset.size) ||
      asset.size < 1 ||
      asset.size > 1e9
    )
      throw Error("Release missing a verified installer digest.");
    return {
      asset,
      version: r.tag_name.slice(1),
      notes: String(r.body || "").slice(0, 4000),
    };
  }
}
async function verify(file, asset) {
  const hash = crypto.createHash("sha256");
  let size = 0;
  for await (const chunk of fs.createReadStream(file)) {
    size += chunk.length;
    hash.update(chunk);
  }
  if (size !== asset.size || "sha256:" + hash.digest("hex") !== asset.digest)
    throw Error("Installer integrity check failed.");
}
function install(
  { app, ipcMain, dialog },
  busy,
  transport = { request, download },
) {
  let release,
    file,
    working = false;
  const state = { current, info: "Ready", percent: 0 };
  async function action(key) {
    if (key === "status" || working) return state;
    working = true;
    try {
      if (key === "check") {
        release = file = null;
        Object.assign(state, {
          available: undefined,
          notes: undefined,
          ready: false,
          percent: 0,
          info: "Checking GitHub…",
        });
        release = select([await (await transport.request()).json()]);
        Object.assign(state, {
          available: release?.version,
          notes: release?.notes,
          info: release ? "Update available" : "Up to date",
          ready: false,
          percent: 0,
        });
      } else if (key === "download" && release) {
        if (state.ready) return state;
        const asset = release.asset;
        const dir = await fs.promises.mkdtemp(
          path.join(app.getPath("temp"), "BlueLine-"),
        );
        const candidate = path.join(dir, "Blue-Line-Setup.exe");
        state.info = "Downloading…";
        try {
          await transport.download(asset, candidate, (percent) => {
            state.percent = percent;
          });
          await verify(candidate, asset);
        } catch (error) {
          state.percent = 0;
          await fs.promises.rm(candidate, { force: true });
          await fs.promises.rmdir(dir);
          throw error;
        }
        file = candidate;
        state.ready = true;
        state.info = "Download verified";
      } else if (key === "install" && file) {
        if (busy()) throw Error("Finish the current operation first.");
        const answer = await dialog.showMessageBox({
          type: "warning",
          buttons: ["Cancel", "Open installer"],
          defaultId: 0,
          cancelId: 0,
          message: "Install Blue Line " + release.version + "?",
          detail:
            "The build is unsigned. Blue Line will close. Choose Open after setup to restart.",
        });
        if (answer.response !== 1) {
          state.info = "Installation cancelled. Verified download retained.";
        } else {
          try {
            await verify(file, release.asset);
          } catch (error) {
            file = null;
            state.ready = false;
            state.percent = 0;
            throw error;
          }
          if (busy()) throw Error("Finish the current operation first.");
          const child = spawn(file, [], {
            detached: true,
            stdio: "ignore",
            windowsHide: true,
          });
          await new Promise((ok, no) => {
            child.once("spawn", ok);
            child.once("error", no);
          });
          child.unref();
          app.quit();
        }
      }
    } catch (e) {
      state.info = e.message;
    } finally {
      working = false;
    }
    return state;
  }
  ipcMain.handle("updates", (_, key) => action(key));
  if (!process.argv.includes("--smoke")) {
    const poll = () => {
      if (!working && !busy() && !state.ready) void action("check");
    };
    poll();
    setInterval(poll, 6 * 60 * 60 * 1000).unref();
  }
}
module.exports = { install, select, verify };
