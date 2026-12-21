const fs = require("node:fs/promises"),
  path = require("node:path");
const { version } = require("./media.cjs");

async function script(file, ...args) {
  // Windows PowerShell may leave a pipe inherited by the emulator. Wait for
  // the launcher process to exit, without waiting for the entire game to exit.
  const exe = process.env.BLUE_POWERSHELL || "pwsh.exe";
  return new Promise((resolve, reject) => {
    const proc = require("node:child_process").spawn(
      exe,
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "RemoteSigned",
        "-File",
        path.join(__dirname, file),
        ...args,
      ],
      {
        cwd: __dirname,
        windowsHide: true,
        timeout: file === "manage.ps1" ? 1200000 : 125000,
        stdio: ["ignore", "pipe", "pipe"],
        env: process.env.BLUE_POWERSHELL
          ? {
              ...process.env,
              PSModulePath: path.join(path.dirname(exe), "Modules"),
            }
          : process.env,
      },
    );
    let out = "",
      err = "";
    proc.stdout.on("data", (b) => (out += b));
    proc.stderr.on("data", (b) => (err += b));
    proc.once("error", reject);
    proc.once("exit", (code) =>
      setTimeout(() => {
        proc.stdout.destroy();
        proc.stderr.destroy();
        if (code !== 0)
          reject(
            Error(
              err.trim().slice(-600) || "Trial helper stopped. Check Faceoff.",
            ),
          );
        else resolve(out.trim());
      }, 120),
    );
  });
}
function install(
  { app, ipcMain },
  current,
  archive,
  readTrial,
  execute = script,
  trialRoot = path.join(__dirname, "trials"),
) {
  let trial,
    busy = false;
  const guarded = async (_, action, policy = {}) => {
    if (busy) throw Error("A trial operation is already running.");
    busy = true;
    try {
      const { snapshot, folder, locations } = current();
      if (locations && !snapshot)
        throw Error(
          "Wait for the save operation to finish and reopen the franchise.",
        );
      if (
        locations &&
        (!locations.faceoff || !locations.saves || !locations.game)
      )
        throw Error("Select the Faceoff, game and save folders in Settings.");
      if (action === "connection") {
        if (!trial)
          return "No isolated game attached. Start and load a franchise.";
        if (snapshot.version !== trial.original)
          return "Open the trial checkpoint to reconnect.";
        const status = await execute(
          "probe.ps1",
          "-Trial",
          trial.id,
          "-Screen",
        );
        if (status === "lost")
          return "Trial closed. Start from the latest verified checkpoint.";
        if (status === "ready" && !trial.sent)
          return "Connected · Advance Day highlighted";
        return trial.sent
          ? "Connected · Waiting for a saved day"
          : "Game detected · Advance Day not verified";
      }
      if (
        trial &&
        (execute === script || execute.probe) &&
        ["advance", "auto"].includes(action)
      ) {
        const state = await execute("probe.ps1", "-Trial", trial.id);
        if (state === "lost") {
          const pending =
            trial.sent ||
            (await fs.stat(path.join(trial.dir, "advance.lock")).then(
              () => true,
              () => false,
            ));
          if (pending)
            throw Error(
              "Connection lost after a day request. Import the saved result or start a new trial from the verified checkpoint. No second request sent.",
            );
          trial = undefined;
        } else if (state !== "connected")
          throw Error("The trial is starting. Wait for the franchise hub.");
      }
      const base =
        locations?.saves ??
        path.join(
          app.getPath("documents"),
          "CrossCrease",
          "Faceoff",
          "_SaveData",
          "PPSA34063",
        );
      const checkpoint =
        snapshot &&
        (await archive.list()).find((c) => c.id === snapshot.version);
      if (
        !snapshot ||
        !/^BeAGM\d+$/.test(snapshot.slot) ||
        (!snapshot.isTestCopy &&
          !checkpoint &&
          path.resolve(folder).toLowerCase() !==
            path.join(base, snapshot.slot).toLowerCase()) ||
        !snapshot.overview.simulationDate
      )
        throw Error("Open a configured save or checkpoint to start a trial.");
      const plan =
        action === "deploy"
          ? require("./deployment.cjs").deployment(snapshot, policy)
          : null;
      if (plan && trial?.sent) throw Error("Finish the pending day first.");
      if (
        plan ||
        action === "start" ||
        action === "boot" ||
        ((action === "auto" || action === "advance") && !trial)
      ) {
        if ((await version(folder)) !== snapshot.version)
          throw Error("The source changed. Reload before starting.");
        const entry = await archive.save(folder, snapshot);
        const dir = await execute(
          "trial.ps1",
          "-Slot",
          snapshot.slot,
          "-Checkpoint",
          entry.folder,
          ...(locations
            ? [
                "-SaveRoot",
                locations.saves,
                "-GameRoot",
                locations.game,
                "-FaceoffRoot",
                locations.faceoff,
              ]
            : []),
        );
        const id = path.basename(dir);
        if (
          !/^blueline-[a-f0-9]{32}$/.test(id) ||
          path.dirname(dir) !== trialRoot
        )
          throw Error("Invalid test path.");
        trial = {
          dir,
          id,
          original: snapshot.version,
          sent: false,
          used: new Set([snapshot.slot]),
        };
        if ((await version(path.join(dir, "baseline"))) !== trial.original) {
          trial = undefined;
          throw Error("Trial copy changed.");
        }
        if (action === "start")
          return "Isolated emulator started. Load the copied franchise and highlight Advance Day.";
        await execute("boot.ps1", "-Trial", trial.id);
        if (action === "boot")
          return "Franchise loaded. Advance Day is highlighted.";
      }
      if (!trial || trial.original !== snapshot.version)
        throw Error("Start a new isolated trial first.");
      if (action === "advance" || (action === "auto" && !trial.sent)) {
        if (trial.sent) throw Error("Already requested. Save the test result.");
        if (trial.used.size >= 12)
          throw Error(
            "Manual slots full. Start a new isolated trial from this checkpoint.",
          );
        const active = path.join(
          trial.dir,
          "_SaveData",
          "PPSA34063",
          snapshot.slot,
        );
        if ((await version(active)) !== snapshot.version)
          throw Error("Trial source changed. Start a fresh session.");
        await execute("advance.ps1", "-Trial", trial.id);
        trial.sent = true;
        if (action === "advance")
          return "Requested Advance Day once. Resolve prompts in the test window and save as a new file.";
      }
      if (action === "auto" && trial.sent)
        await execute(
          "autosave.ps1",
          "-Trial",
          trial.id,
          ...(policy.offers ? ["-PauseOffers"] : []),
          ...(policy.lines ? ["-PauseLines"] : []),
        );
      if (plan) {
        await fs.writeFile(
          path.join(trial.dir, "management.json"),
          JSON.stringify(plan),
          { flag: "wx" },
        );
        await execute("manage.ps1", "-Trial", trial.id);
      }
      const management = action === "management" || !!plan;
      if (management && trial.sent)
        throw Error("Finish importing the advanced day first.");
      if (!management && (!["result", "auto"].includes(action) || !trial.sent))
        throw Error("Request a day advance first.");
      const root = path.join(trial.dir, "_SaveData", "PPSA34063");
      const dirs = (await fs.readdir(root, { withFileTypes: true })).filter(
        (f) =>
          f.isDirectory() &&
          /^BeAGM(?:[0-9]|1[01])$/.test(f.name) &&
          !trial.used.has(f.name),
      );
      if (dirs.length !== 1)
        throw Error(
          "Expected one new manual test slot. Use Save File > Create New File.",
        );
      const dir = path.join(root, dirs[0].name);
      const { message, next } = await readTrial(
        dir,
        snapshot,
        management,
        plan,
      );
      if ((await version(dir)) !== next)
        throw Error("Trial changed while importing.");
      if (!management)
        await fs.rename(
          path.join(trial.dir, "advance.lock"),
          path.join(trial.dir, "verified-" + trial.used.size + ".lock"),
        );
      trial.used.add(dirs[0].name);
      trial.original = next;
      trial.sent = false;
      if (plan) {
        trial = undefined;
        return (
          "Saved in Results as checkpoint " +
          next.slice(0, 8) +
          ". Close the trial and open that checkpoint before continuing."
        );
      }
      if (action === "auto") return { next, message };
      return (
        message +
        " Open checkpoint " +
        next.slice(0, 8) +
        " to continue in the running trial."
      );
    } finally {
      busy = false;
    }
  };
  ipcMain.handle("trial", async (...args) => {
    if (execute !== script) return guarded(...args);
    try {
      return await guarded(...args);
    } catch (e) {
      const raw = String(e.message);
      const code =
        raw.match(/SESSION_[A-Z]+/)?.[0] ??
        (/already running/.test(raw)
          ? "BUSY"
          : /paused|expected|verify Advance/i.test(raw)
            ? "NOT_READY"
            : "TRIAL_FAILED");
      const message =
        code === "SESSION_LOST"
          ? "The isolated game closed. Reopen the last verified checkpoint and retry."
          : code.startsWith("SESSION_")
            ? "Unable to verify the isolated controller. Start a fresh trial."
            : /\.ps1|CategoryInfo|FullyQualifiedErrorId|timed out/i.test(raw)
              ? (raw.match(
                  /(?:Offer paused|Lineup paused|Could not verify|Paused at|Startup paused)[^\r\n|]+/,
                )?.[0] ??
                "Trial paused. Check the game window, paths and session before retrying.")
              : raw;
      await fs
        .appendFile(
          path.join(app.getPath("userData"), "trial.log"),
          JSON.stringify({
            time: new Date(),
            code,
            action: args[1],
            detail: raw.replace(/[A-Z]:[^\r\n]+/gi, "[local path]"),
          }) + "\n",
        )
        .catch(() => {});
      return { failure: { code, message } };
    }
  });
  return () => busy;
}
module.exports = { install };
