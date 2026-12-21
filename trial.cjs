const { execFile } = require("node:child_process");
const run = require("node:util").promisify(execFile);
const fs = require("node:fs/promises"),
  path = require("node:path");
const { version } = require("./media.cjs");

async function script(file, ...args) {
  const { stdout } = await run(
    "pwsh.exe",
    ["-NoProfile", "-File", path.join(__dirname, file), ...args],
    { cwd: __dirname, windowsHide: true, timeout: 60000 },
  );
  return stdout.trim();
}
function install({ app, ipcMain }, current, readTrial) {
  let trial,
    busy = false;
  ipcMain.handle("trial", async (_, action) => {
    if (busy) throw Error("A trial operation is already running.");
    busy = true;
    try {
      const { snapshot, folder } = current();
      const base = path.join(
        app.getPath("documents"),
        "CrossCrease",
        "Faceoff",
        "_SaveData",
        "PPSA34063",
      );
      if (
        !snapshot ||
        !/^BeAGM\d+$/.test(snapshot.slot) ||
        path.resolve(folder).toLowerCase() !==
          path.join(base, snapshot.slot).toLowerCase() ||
        !snapshot.overview.simulationDate
      )
        throw Error("Open an original CrossCrease slot to start a trial.");
      if (action === "start") {
        if ((await version(folder)) !== snapshot.version)
          throw Error("The source changed. Reload before starting.");
        const dir = await script("trial.ps1", "-Slot", snapshot.slot);
        const id = path.basename(dir);
        if (
          !/^blueline-[a-f0-9]{32}$/.test(id) ||
          path.dirname(dir) !== path.join(__dirname, "trials")
        )
          throw Error("Invalid test path.");
        trial = { dir, id, original: snapshot.version, sent: false };
        if ((await version(path.join(dir, "baseline"))) !== trial.original) {
          trial = undefined;
          throw Error("Trial copy changed.");
        }
        return "Isolated emulator started. Load the copied franchise and highlight Advance Day.";
      }
      if (!trial || trial.original !== snapshot.version)
        throw Error("Start a new isolated trial first.");
      if (action === "advance") {
        if (trial.sent) throw Error("Already requested. Save the test result.");
        await script("advance.ps1", "-Trial", trial.id);
        trial.sent = true;
        return "Requested Advance Day once. Resolve prompts in the test window and save as a new file.";
      }
      if (action !== "result" || !trial.sent)
        throw Error("Request a day advance first.");
      const root = path.join(trial.dir, "_SaveData", "PPSA34063");
      const dirs = (await fs.readdir(root, { withFileTypes: true })).filter(
        (f) =>
          f.isDirectory() &&
          /^BeAGM(?:[0-9]|1[01])$/.test(f.name) &&
          f.name !== snapshot.slot,
      );
      if (dirs.length !== 1)
        throw Error(
          "Expected one new manual test slot. Use Save File > Create New File.",
        );
      const dir = path.join(root, dirs[0].name);
      const result = await readTrial(dir, snapshot);
      return result;
    } finally {
      busy = false;
    }
  });
}
module.exports = { install };
