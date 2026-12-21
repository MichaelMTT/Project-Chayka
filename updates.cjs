const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFile, spawn } = require("node:child_process");
const { pipeline } = require("node:stream/promises");
const current = require("./package.json").version;
const repo = "repos/MichaelMTT/blue-line/releases";
const args = (url, type = "application/vnd.github+json") => [
  "api",
  "--hostname",
  "github.com",
  "-H",
  "Accept: " + type,
  url,
];
const options = {
  windowsHide: true,
  timeout: 30000,
  env: { ...process.env, GH_PROMPT_DISABLED: "1" },
};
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
    const asset = r.assets.find((a) => a.name === "Blue-Line-Setup.exe");
    if (
      !asset ||
      !Number.isSafeInteger(asset.id) ||
      !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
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
  const data = await fs.promises.readFile(file);
  if (
    data.length !== asset.size ||
    "sha256:" + crypto.createHash("sha256").update(data).digest("hex") !==
      asset.digest
  )
    throw Error("Installer integrity check failed.");
}
function install({ app, ipcMain, dialog }, busy) {
  const gh = path.join(
    process.env.ProgramFiles || "C:/Program Files",
    "GitHub CLI",
    "gh.exe",
  );
  let release,
    file,
    working = false;
  const state = { current, info: "Ready", percent: 0 };
  async function action(key) {
    if (key === "status" || working) return state;
    working = true;
    try {
      if (key === "check") {
        state.info = "Checking GitHub…";
        if (!fs.existsSync(gh))
          throw Error(
            "Private updates require GitHub CLI in Program Files and gh auth login with repository access.",
          );
        const { stdout } = await require("node:util")
          .promisify(execFile)(gh, args(repo), options)
          .catch(() => {
            throw Error(
              "Check your connection and GitHub access to the private repository.",
            );
          });
        release = select(JSON.parse(stdout));
        file = null;
        Object.assign(state, {
          available: release?.version,
          notes: release?.notes,
          info: release ? "Update available" : "Up to date",
          ready: false,
          percent: 0,
        });
      } else if (key === "download" && release) {
        const asset = release.asset;
        const dir = await fs.promises.mkdtemp(
          path.join(app.getPath("temp"), "BlueLine-"),
        );
        const candidate = path.join(dir, "Blue-Line-Setup.exe");
        const child = spawn(
          gh,
          args(repo + "/assets/" + asset.id, "application/octet-stream"),
          { ...options, timeout: 300000, stdio: ["ignore", "pipe", "ignore"] },
        );
        let count = 0;
        state.info = "Downloading…";
        child.stdout.on("data", (b) => {
          count += b.length;
          if (count > asset.size) child.kill();
          state.percent = Math.min(100, Math.floor((100 * count) / asset.size));
        });
        await Promise.all([
          pipeline(
            child.stdout,
            fs.createWriteStream(candidate, { flags: "wx" }),
          ),
          new Promise((resolve, reject) => {
            child.on("error", reject);
            child.once("exit", (code) =>
              code ? reject(Error("Download interrupted. Retry.")) : resolve(),
            );
          }),
        ]);
        await verify(candidate, asset);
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
        if (answer.response) {
          await verify(file, release.asset);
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
  if (!process.argv.includes("--smoke")) void action("check");
}
module.exports = { install, select, verify };
