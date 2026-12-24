const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  path = require("node:path"),
  { discover, valid } = require("../../src/main/discovery.cjs");
test("portable RC15, installation metadata and independent save override", async () => {
  const root = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "blue-paths-"),
  );
  const file = async (n) => {
    const f = path.join(root, n);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, "content");
  };
  for (const f of [
    "builds/rc15/kyty_emulator.exe",
    "builds/rc15/cfgGlobal.json",
    "Game/eboot.bin",
    "Game/Data/test",
    "Slots/BeAGM0/DATA",
    "Slots/BeAGM0/INDEX",
    "Slots/BeAGM0/NAME",
    "Slots/BeAGM0/sce_sys/param.bin",
  ])
    await file(f);
  await fs.writeFile(path.join(root, "game_path.txt"), "Game");
  assert.equal(await valid("saves", path.join(root, "Slots")), false);
  await fs.writeFile(path.join(root, "Slots/BeAGM0/NAME"), "BeAGM0\0");
  assert.deepEqual(
    await discover(
      { saves: path.join(root, "Slots"), game: "bad" },
      root,
      [root],
      {},
    ),
    {
      game: path.join(root, "Game"),
      faceoff: root,
      saves: path.join(root, "Slots"),
    },
  );
  assert.equal(await valid("saves", root), false);
});
test("archive and installation changes invalidate the local game cache", async () => {
  const { mediaKey } = require("../../src/main/discovery.cjs");
  const root = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "blue-assets-"),
  );
  const before = await mediaKey(root);
  await fs.writeFile(path.join(root, "eboot.bin"), "local");
  assert.notEqual(before, await mediaKey(root));
  assert.notEqual(
    await mediaKey(root),
    await mediaKey(path.join(root, "other")),
  );
});
