const fs = require("node:fs");
const path = require("node:path");
const { execFile, spawn } = require("node:child_process");
const { manifest, stageUpdate, archive, rangeArgs } = require("./chayka-files.cjs");
const { promisify } = require("node:util");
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
function start(win, { app, ipcMain, dialog, shell }, cli = {}) {
  const dir = app.getPath("userData");
  const account = path.join(dir, "beta-account.txt");
  const installed = app.getVersion();
  let login = "";
  try {
    const saved = fs.readFileSync(account, "utf8").trim();
    if (/^[a-z0-9-]+$/i.test(saved)) login = saved;
  } catch {
    /* Missing or unreadable preferences never prevent offline play. */
  }
  let busy = false,
    message = "",
    tag = null;
  const gh =
    cli.file ||
    path.join(
      process.env.ProgramW6432 || process.env.ProgramFiles || "C:/Program Files",
      "GitHub CLI",
      "gh.exe",
    );
  const env = {
    ...process.env,
    GH_PROMPT_DISABLED: "1",
    GH_NO_UPDATE_NOTIFIER: "1",
    GH_HOST: "github.com",
    NO_COLOR: "1",
  };
  for (const key of Object.keys(env))
    if (/^(GH_TOKEN|GITHUB_TOKEN|GH_CONFIG_DIR|GH_REPO|GH_DEBUG)$/i.test(key)) delete env[key];
  const options = { env, cwd: dir, windowsHide: true, timeout: 25000 };
  const run =
    cli.run ||
    (async (args, timeout = 25000) =>
      (await promisify(execFile)(gh, args, { ...options, timeout })).stdout.trim());
  const identity = () => run(["api", "user", "--jq", ".login"]);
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
    if (!fs.existsSync(gh)) {
      if (
        await ask(
          "GitHub CLI is required",
          "Install GitHub CLI for Windows in Program Files, then choose Connect GitHub again. You can also download releases manually.",
          "Open GitHub CLI",
        )
      )
        await shell.openExternal("https://cli.github.com/");
      return;
    }
    let user;
    try {
      user = await identity();
    } catch {
      if (
        !(await ask(
          "Sign in with GitHub CLI?",
          "GitHub will show the permissions in your browser. This signs in the system GitHub CLI and may change its active account. Use an account with Project Chayka access.",
          "Sign in",
        ))
      )
        return;
      await new Promise((resolve, reject) => {
        const child = (cli.spawn || spawn)(
          gh,
          ["auth", "login", "--hostname", "github.com", "--web"],
          { ...options, timeout: 180000, stdio: ["pipe", "pipe", "pipe"] },
        );
        let output = "",
          shown = false;
        const read = (chunk) => {
          output = (output + chunk).slice(-2048);
          const code = output.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/);
          if (!shown && code) {
            shown = true;
            message = "Enter " + code[0] + " at github.com/login/device. Never share this code.";
            // The CLI opens the browser in interactive terminals only.
            shell.openExternal("https://github.com/login/device").catch(() => {});
          }
        };
        child.stderr.on("data", read);
        child.stdout.on("data", read);
        child.stdin.on("error", () => {});
        child.stdin.end("\n");
        child.once("error", reject);
        child.once("close", (code) => (code === 0 ? resolve() : reject(Error("Sign-in failed"))));
      });
      message = "";
      user = await identity();
    }
    if (!/^[a-z0-9-]+$/i.test(user)) throw Error("Unexpected account");
    if (
      !(await ask(
        "Connect @" + user + "?",
        "Check private Project Chayka releases at startup. No career data is sent. Downloads and installation require your approval.",
        "Connect",
      ))
    )
      return;
    const rows = await releases();
    fs.writeFileSync(account, user);
    login = user;
    showVersion(rows);
  }
  const releases = async () =>
    JSON.parse(
      await run([
        "release",
        "list",
        "-R",
        repo,
        "--exclude-drafts",
        "--limit",
        "100",
        "--json",
        "tagName,isDraft,isPrerelease",
      ]),
    );
  function showVersion(rows) {
    tag = latest(rows, installed);
    message = tag ? "Update available · " + tag : "Up to date";
  }
  async function update() {
    const target = tag;
    const version = target.slice(1);
    message = "Reading update index…";
    const temp = fs.mkdtempSync(path.join(app.getPath("temp"), "Chayka-"));
    let files;
    try {
      await run(
        ["release", "download", target, "-R", repo, "-D", temp, "-p", "SHA256SUMS.txt"],
        90000,
      );
      files = manifest(fs.readFileSync(path.join(temp, "SHA256SUMS.txt"), "utf8"), version);
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
    const meta = JSON.parse(await run(["api", "repos/" + repo + "/releases/tags/" + target]));
    const asset = archive(meta, version);
    const range = async (start, length) => {
      if (!length) return Buffer.alloc(0);
      const args = rangeArgs(asset, start, length);
      const data = cli.range
        ? await cli.range(args, start, length)
        : (
            await promisify(execFile)(gh, args, {
              ...options,
              encoding: "buffer",
              timeout: 600000,
              maxBuffer: length + 8192,
            })
          ).stdout;
      if (data.length !== length) throw Error("Expected partial response");
      return data;
    };
    message = "Comparing local game files…";
    const parent = path.join(
      cli.local || process.env.LOCALAPPDATA || app.getPath("userData"),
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
    const staged = await stageUpdate({
      root: path.dirname(app.getPath("exe")),
      parent,
      version,
      files,
      range,
      approve: async (count, total) => {
        if (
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
        message = "Downloading changes…";
        return true;
      },
      progress: (n, total) => {
        message = "Verified " + n + " of " + total + " changed files";
      },
    });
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
  const state = () => ({ installed, login, busy, message, tag });
  async function action(name) {
    if (name === "status" || busy) return state();
    busy = true;
    try {
      if (name === "disconnect") {
        fs.rmSync(account, { force: true });
        login = "";
        tag = null;
        message = "Disconnected. GitHub CLI remains signed in.";
      } else if (name === "manual") await shell.openExternal(releaseUrl);
      else if (name === "connect" && !login) {
        message = "";
        await connect();
      } else if (login && (name === "check" || name === "update")) {
        message = "Checking GitHub…";
        if ((await identity()) !== login) {
          tag = null;
          message = "GitHub account changed. Disconnect and reconnect.";
        } else if (name === "check") showVersion(await releases());
        else {
          showVersion(await releases());
          if (tag) await update();
        }
      }
    } catch {
      tag = null;
      message =
        name === "update"
          ? "Update stopped. Your current version is unchanged. Check access, disk space and connection, then retry."
          : "Cannot check releases. Check GitHub CLI sign-in, repository access and connection.";
    } finally {
      busy = false;
    }
    return state();
  }
  ipcMain.handle("beta:action", (event, name) => {
    if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return;
    return action(name);
  });
  if (login) void action("check");
}
module.exports = { start, latest };
