const fs = require("node:fs");
const path = require("node:path");
const { github } = require("./chayka-github.cjs");
const { afterLaunch } = require("./chayka-cleanup.cjs");
const { manifest, stageUpdate, verifyFiles, archive } = require("./chayka-files.cjs");

const repo = "MichaelMTT/Project-Chayka";

const releaseUrl = "https://github.com/" + repo + "/releases";

function version(tag) {
  const m = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-beta\.(\d{1,6}))?$/.exec(tag);
  return m && [+m[1], +m[2], +m[3], m[4] ? +m[4] : Infinity];
}
function latest(rows, current) {
  let best = version(current),
    result = null;
  if (!best) throw Error("Unknown installed version");
  for (const row of rows) {
    const v = version(row.tagName);
    if (
      row.isDraft ||
      (version(current)[3] === Infinity && (row.isPrerelease || row.tagName.includes("-beta."))) ||
      !v ||
      !row.tagName.startsWith("v") ||
      (row.isPrerelease && !row.tagName.includes("-beta."))
    )
      continue;
    const i = v.findIndex((n, j) => n !== best[j]);
    if (i >= 0 && v[i] > best[i]) {
      best = v;
      result = row.tagName;
    }
  }
  return result;
}
function meter(total, clock = () => performance.now()) {
  const start = clock();
  let bytes = 0;
  return {
    add(n) {
      bytes += n;
    },
    snapshot() {
      const elapsed = (clock() - start) / 1000;
      const speed = elapsed >= 0.5 ? bytes / elapsed : 0;
      return {
        bytes,
        total,
        speed,
        seconds: bytes === total ? 0 : speed ? Math.ceil((total - bytes) / speed) : null,
      };
    },
  };
}
function start(win, electron, opts = {}) {
  const { app, ipcMain, dialog, shell } = electron;
  const dir = app.getPath("userData");
  const installed = app.getVersion();
  const client = opts.client || github(electron, dir);
  const { identity, releases } = client;
  let transfer;
  let login = client.login(),
    busy = false,
    message = "",
    tag = null,
    started = false;
  const parent = path.join(
    opts.local || process.env.LOCALAPPDATA || app.getPath("userData"),
    "Programs",
    "Project Chayka",
  );
  const shortcut = path.join(
    app.getPath("appData"),
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Project Chayka.lnk",
  );

  const ask = async (title, detail, ok) =>
    (
      await dialog.showMessageBox(win, {
        type: "question",
        message: title,
        detail,
        buttons: [ok, "Cancel"],
        defaultId: 1,
        cancelId: 1,
      })
    ).response === 0;
  async function connect() {
    const rows = await client.connect((code) => {
      message = "Enter " + code + " at github.com/login/device. Never share this code.";
    });
    login = client.login();
    showVersion(rows);
  }
  function showVersion(rows) {
    tag = latest(rows, installed);
    message = tag ? "Update available · " + tag : "Up to date";
  }
  async function verify() {
    const target = "v" + installed;
    if (!version(installed)) throw Error("Unknown installed version");
    if (
      !(await ask(
        "Verify " + target + "?",
        "Compare installed game files with the release index from GitHub. This may take a few minutes. Extra files, careers and custom folders are excluded. Nothing will be replaced.",
        "Verify files",
      ))
    ) {
      message = "Verification cancelled.";
      return;
    }
    message = "Reading the installed version’s release index…";
    const meta = await client.metadata(target);
    if (meta.draft !== false || meta.tag_name !== target) throw Error("Wrong release");
    const files = manifest(await client.index(meta), installed);
    message = "Verifying " + files.length + " game files…";
    const count = await verifyFiles(path.dirname(app.getPath("exe")), files);
    message = count
      ? count +
        " of " +
        files.length +
        " files missing or different for " +
        target +
        ". Open Releases and extract the matching portable ZIP into a new folder. Keep your current folder."
      : "All " + files.length + " listed files match " + target + ". Extra files were not checked.";
  }
  function protectedPaths() {
    try {
      const paths = [dir];
      if (fs.lstatSync(shortcut, { throwIfNoEntry: false }))
        paths.push(shell.readShortcutLink(shortcut).target);
      const settings = path.join(dir, "art.json");
      if (fs.lstatSync(settings, { throwIfNoEntry: false })) {
        const { folder } = JSON.parse(fs.readFileSync(settings, "utf8"));
        if (folder !== null) paths.push(folder);
      }
      return paths;
    } catch {
      return null; // Cannot establish which folders are in use.
    }
  }
  async function update() {
    const target = tag;
    const version = target.slice(1);
    message = "Reading update index…";
    const meta = await client.metadata(target);
    const files = manifest(await client.index(meta), version);
    const asset = archive(meta, version);
    const range = (start, length) => client.range(asset, start, length, transfer.add);
    message = "Comparing local game files…";
    const staged = await stageUpdate({
      protectedPaths: protectedPaths(),
      root: path.dirname(app.getPath("exe")),
      parent,
      version,
      files,
      range,
      preview: async (count, total) => {
        if (
          !(await ask(
            "Update to " + target + "?",
            "Estimated download: " +
              count +
              " files (" +
              (total / 1e6).toFixed(2) +
              " MB). The game will verify and copy local files first. Allow space for a second copy. If the download changes, you’ll be asked again.",
            "Verify and download",
          ))
        )
          return false;
        message = "Verifying and copying local game files…";
        return true;
      },
      approve: async (count, total, confirmed) => {
        if (
          !confirmed &&
          !(await ask(
            "Update to " + target + "?",
            count +
              " new or changed files (" +
              (total / 1e6).toFixed(2) +
              " MB). Unchanged files are copied locally. The previous version stays available. Allow disk space for a second copy.",
            "Download changes",
          ))
        )
          return false;
        if ((await identity()) !== login) throw Error("Account changed");
        transfer = meter(total);
        message = "Downloading changes...";
        return true;
      },
      progress: (n, total) => {
        message = "Verified " + n + " of " + total + " changed files";
      },
    });
    transfer = undefined;
    if (!staged) {
      showVersion(await releases());
      return;
    }
    if (
      !(await ask(
        "Restart with " + target + "?",
        "This unsigned build passed the file checks. Restart updates your Start menu shortcut. Your existing installation and careers stay on disk.",
        "Restart",
      ))
    ) {
      await fs.promises.rm(path.dirname(staged), { recursive: true, force: true });
      showVersion(await releases());
      return;
    }
    if (!shell.writeShortcutLink(shortcut, "create", { target: staged, cwd: path.dirname(staged) }))
      throw Error("Shortcut failed");
    app.relaunch({ execPath: staged, args: [] });
    app.quit();
  }
  const state = () => ({ installed, login, busy, message, tag, transfer: transfer?.snapshot() });
  async function action(name) {
    if (name === "status" || busy) return state();
    busy = true;
    try {
      if (name === "disconnect") {
        client.disconnect();
        login = "";
        tag = null;
        message = "Disconnected. Local sign-in removed.";
      } else if (name === "manual") await shell.openExternal(releaseUrl);
      else if (name === "connect" && !login) {
        message = "";
        await connect();
      } else if (login && (name === "check" || name === "update" || name === "verify")) {
        message = "Checking GitHub…";
        if ((await identity()) !== login) {
          tag = null;
          message = "GitHub account changed. Disconnect and reconnect.";
        } else if (name === "check") showVersion(await releases());
        else if (name === "verify") await verify();
        else {
          showVersion(await releases());
          if (tag) await update();
        }
      }
    } catch {
      tag = null;
      message =
        name === "verify"
          ? "Could not verify files. Check your connection, release access and local file permissions. No files changed."
          : name === "update"
            ? "Update stopped. Your current version is unchanged. Check access, disk space and connection, then retry."
            : "Check your connection and private repository access. Reconnect GitHub if needed.";
    } finally {
      login = client.login();
      busy = false;
      transfer = undefined;
    }
    return state();
  }
  ipcMain.handle("beta:action", (event, name) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return;
    if (!started && name === "status") {
      started = true;
      const root = path.dirname(app.getPath("exe"));
      if (path.dirname(root) === parent)
        setTimeout(() => {
          try {
            if (!win.isDestroyed() && !win.webContents.isCrashed())
              afterLaunch(parent, dir, root, shell.readShortcutLink(shortcut).target);
          } catch {}
        }, 15000).unref();
    }
    return action(name);
  });
  if (login) void action("check");
}
module.exports = { start, latest, meter };
