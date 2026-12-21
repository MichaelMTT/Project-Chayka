const test = require("node:test");
const assert = require("node:assert/strict");
const { matchFolder, version, install } = require("./media.cjs");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const one = {
  offset: 1,
  playerId: 1,
  portraitEnabled: true,
  portraitId: 17,
  name: "Sam Éxample",
  bio: { birth: "2000-01-01" },
};
test("exact normalized full names, numeric IDs and ambiguous filenames", () => {
  assert.deepEqual(
    [...matchFolder([one], ["Sam_Example.jpg", "17.png"]).values()],
    ["Sam_Example.jpg"],
  );
  assert.equal(
    matchFolder([one, { ...one, playerId: 2 }], ["Sam Example.jpeg"]).size,
    0,
  );
  assert.equal(matchFolder([one], ["17.png", "17.jpg"]).size, 0);
  assert.equal(
    matchFolder([{ ...one, portraitEnabled: false }], ["17.png"]).size,
    0,
  );
  assert.equal(matchFolder([one], ["17.PNG"]).size, 1);
});
test("pair status and bounded local portrait import", async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "blueline-test-"));
  const file = (n) => path.join(folder, n);
  const put = (n, v) => fs.writeFile(file(n), v);
  await put("DATA", "one");
  await put("INDEX", "two");
  const snapshot = { version: await version(folder), players: [one] };
  const handlers = {};
  let selection = folder;
  const png = Buffer.from([1, 2, 3]);
  const image = {
    isEmpty: () => false,
    getSize: () => ({ width: 100 }),
    resize: () => ({ toPNG: () => png }),
  };
  install(
    {
      app: { getPath: () => folder },
      ipcMain: { handle: (n, f) => (handlers[n] = f) },
      dialog: { showOpenDialog: async () => ({ filePaths: [selection] }) },
      nativeImage: { createFromBuffer: () => image },
    },
    () => ({ snapshot, folder }),
  );
  assert.equal(await handlers.status(), "synced");
  await put("INDEX", "three");
  assert.equal(await handlers.status(), "changed");
  await put("INDEX", "two");
  await put("DATA", "four");
  assert.equal(await handlers.status(), "changed");
  await fs.unlink(file("INDEX"));
  assert.equal(await handlers.status(), "unavailable");
  const photo = (action) => handlers.photos(null, action, 1);
  await put("17.png", png);
  assert.match(await photo("folder"), /^1 filename/);
  assert.equal(await photo("get"), "data:image/png;base64,AQID");
  selection = file("17.png");
  await photo("choose");
  await photo("unlink");
  assert.equal(await photo("get"), "data:image/png;base64,AQID");
  await photo("reset");
  assert.equal(await photo("get"), null);
  await fs.unlink(file("17.png"));
  await fs.unlink(file("DATA"));
  await fs.rmdir(file("local-photos"));
  await fs.rmdir(folder);
});

test("empty normalized names require an enabled portrait ID", () => {
  const player = { ...one, name: "---" };
  assert.equal(matchFolder([player], ["_.png"]).size, 0);
  assert.deepEqual([...matchFolder([player], ["_.png", "17.jpg"]).values()], ["17.jpg"]);
});
