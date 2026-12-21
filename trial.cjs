const { execFile } = require("node:child_process");
const run = require("node:util").promisify(execFile);
const fs = require("node:fs/promises"),
  path = require("node:path");
const { version } = require("./media.cjs");

async function script(file, ...args) {
  const { stdout } = await run(
    "pwsh.exe",
    ["-NoProfile", "-File", path.join(__dirname, file), ...args],
    { cwd: __dirname, windowsHide: true, timeout: 120000 },
  );
  return stdout.trim();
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
  ipcMain.handle("trial", async (_, action, policy = {}) => {
    if (busy) throw Error("A trial operation is already running.");
    busy = true;
    try {
      const { snapshot, folder, locations } = current();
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
      if (action === "start") {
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
            ? ["-SaveRoot", locations.saves, "-GameRoot", locations.game]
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
        return "Isolated emulator started. Load the copied franchise and highlight Advance Day.";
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
      if (!["result", "auto"].includes(action) || !trial.sent)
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
      const { message, next } = await readTrial(dir, snapshot);
      if ((await version(dir)) !== next)
        throw Error("Trial changed while importing.");
      await fs.rename(
        path.join(trial.dir, "advance.lock"),
        path.join(trial.dir, "verified-" + trial.used.size + ".lock"),
      );
      trial.used.add(dirs[0].name);
      trial.original = next;
      trial.sent = false;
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
  });
}
module.exports = { install };
