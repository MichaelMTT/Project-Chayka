const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path");
const { version } = require("../../src/main/media.cjs");
test("same-day imports preserve history and reject removed simulation commands", async () => {
  const root = await fs.mkdtemp(
    path.join(require("os").tmpdir(), "blue-test-"),
  );
  const archive = require("../../src/main/progress.cjs").archive(path.join(root, "archive"));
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
        overview: { simulationDate: "2026-10-20", season: { games: [] } },
      },
    };
  }
  let launches = 0;
  let current = await slot(0),
    action,
    next;
  const initial = current.snapshot.version;
  await fs.cp(current.folder, path.join(dir, "baseline"), { recursive: true });
  require("../../src/main/trial.cjs").install(
    {
      app: { getPath: () => root },
      ipcMain: { handle: (_, f) => (action = (a) => f(null, a)) },
    },
    () => current,
    archive,
    async (folder, d, sameDay) => {
      assert.equal(sameDay, true);
      assert.equal(folder, next.folder);
      await archive.save(folder, next.snapshot, d.version);
      return { next: next.snapshot.version, message: "done" };
    },
    async (f) => {
      if (f === "trial.ps1") {
        launches++;
        return dir;
      }
      assert.fail(f);
    },
    root,
  );
  for (const old of ["boot", "auto", "advance", "result"]) {
    assert.equal((await action(old)).failure.code, "UNSUPPORTED");
  }
  assert.equal(launches, 0);
  assert.equal(await action("attached"), "");
  const start = action("start");
  await assert.rejects(action("start"), /already running/);
  await start;
  assert.equal(await action("attached"), "attached");
  assert.equal(launches, 1);
  await assert.rejects(action("management"), /Expected/);
  for (let n = 1; n <= 2; n++) {
    next = await slot(n);
    await action("management");
    current = next;
  }
  const rows = await archive.list();
  assert.equal(rows.length, 3);
  assert.ok(rows.every((r) => r.line === initial));
  const entry = await archive.verify(initial);
  await fs.writeFile(path.join(entry.folder, "INDEX"), "changed");
  await assert.rejects(archive.verify(initial), /changed/);
});
