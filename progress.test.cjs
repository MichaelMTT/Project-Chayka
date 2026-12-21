const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path");
const { version } = require("./media.cjs");
test("two advances require separate verified saves and preserve their parent", async () => {
  const root = await fs.mkdtemp(
    path.join(require("os").tmpdir(), "blue-test-"),
  );
  const archive = require("./progress.cjs").archive(path.join(root, "archive"));
  const dir = path.join(root, "blueline-" + "f".repeat(32));
  const saves = path.join(dir, "_SaveData", "PPSA34063");
  async function slot(n) {
    const folder = path.join(saves, "BeAGM" + n);
    await fs.mkdir(path.join(folder, "sce_sys"), { recursive: true });
    for (const file of ["NAME", "DATA", "INDEX"])
      await fs.writeFile(path.join(folder, file), file + n);
    return {
      folder,
      snapshot: {
        version: await version(folder),
        isTestCopy: true,
        controlledTeam: 20,
        teams: { 20: "Ottawa" },
        slot: path.basename(folder),
        overview: { simulationDate: "2026-10-2" + n, season: { games: [] } },
      },
    };
  }
  let paused = false,
    launches = 0;
  let current = await slot(0),
    action,
    next;
  const initial = current.snapshot.version;
  await fs.cp(current.folder, path.join(dir, "baseline"), { recursive: true });
  require("./trial.cjs").install(
    {
      app: { getPath: () => root },
      ipcMain: { handle: (_, f) => (action = (a) => f(null, a)) },
    },
    () => current,
    archive,
    async (folder, d) => {
      assert.equal(folder, next.folder);
      await archive.save(folder, next.snapshot, d.version);
      return { next: next.snapshot.version, message: "done" };
    },
    async (f) => {
      if (f === "trial.ps1") return dir;
      if (f === "boot.ps1") {
        launches++;
        return "Ready";
      }
      if (f === "autosave.ps1") {
        if (!paused) {
          paused = true;
          throw Error("Decision required");
        }
        next = await slot(3);
        return;
      }
      await fs.writeFile(path.join(dir, "advance.lock"), "1", { flag: "wx" });
    },
    root,
  );
  await action("boot");
  assert.equal(launches, 1);
  for (let n = 1; n < 3; n++) {
    await action("advance");
    await assert.rejects(action("advance"), /Already/);
    await assert.rejects(action("management"), /advanced day/);
    await assert.rejects(action("result"), /Expected/);
    next = await slot(n);
    await action("result");
    await assert.rejects(action("advance"), /Start/);
    current = next;
  }
  await assert.rejects(action("auto"), /Decision required/);
  const result = await action("auto");
  assert.equal(result.next, next.snapshot.version);
  current = next;
  next = await slot(4);
  await action("management");
  const rows = await archive.list();
  assert.equal(rows.length, 5);
  assert.ok(rows.every((r) => r.line === initial));
  const entry = await archive.verify(initial);
  await fs.writeFile(path.join(entry.folder, "INDEX"), "changed");
  await assert.rejects(archive.verify(initial), /changed/);
});
