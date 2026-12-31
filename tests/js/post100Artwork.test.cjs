const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
function harness(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "chayka-art-check-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const parent = path.join(root, "Project Chayka"),
    current = path.join(parent, "build-abc001"),
    legacy = path.join(parent, "build-abc000"),
    profile = path.join(root, "profile");
  for (const d of [current, legacy, profile]) fs.mkdirSync(d, { recursive: true });
  const setting = path.join(profile, "art.json");
  const pack = (d, label) => {
    let dir = path.join(d, "Chayka Assets");
    fs.mkdirSync(path.join(dir, "data"), { recursive: true });
    fs.writeFileSync(path.join(dir, "data/clubs.csv"), "city,nickname\nDistrict," + label);
    return dir;
  };
  function start(choice) {
    const handlers = {},
      electron = {
        app: {
          isPackaged: true,
          getPath: (k) => {
            assert.equal(k, "userData");
            return profile;
          },
        },
        ipcMain: { handle: (k, f) => (handlers[k] = f) },
        protocol: { registerSchemesAsPrivileged() {}, handle() {} },
        dialog: {
          showOpenDialog: async () => (choice ? { filePaths: [choice] } : { canceled: true }),
        },
      };
    const art = {};
    new Function(
      "exports",
      "require",
      "process",
      fs.readFileSync(path.resolve(__dirname, "../../src/main/chayka-art.cjs"), "utf8"),
    )(art, (k) => (k === "electron" ? electron : require(k)), {
      execPath: path.join(current, "Project Chayka.exe"),
    });
    art.start({});
    return handlers;
  }
  return { root, current, legacy, profile, parent, pack, setting, start };
}
test("fresh generated install, shared local pack and explicit opt-out survive versioned launches", (t) => {
  const { start, parent, pack, setting } = harness(t);
  assert.equal(start()["art:read"](), null);
  pack(parent, "Shared");
  assert.match(start()["art:read"]().tables.clubs, /Shared/);
  start()["art:forget"]();
  assert.deepEqual(JSON.parse(fs.readFileSync(setting)), { folder: null });
  assert.equal(start()["art:read"](), null);
});
test("unselected beta.39 pack stays discoverable until a durable selection replaces it, invalid choices do not persist", async (t) => {
  const { start, legacy, pack, root, setting, profile } = harness(t);
  pack(legacy, "Legacy");
  fs.writeFileSync(path.join(legacy, "Project Chayka.exe"), "");
  const old = start()["art:read"]();
  assert.match(old.tables.clubs, /Legacy/);
  assert.match(old.warning, /versioned/);
  const permanent = path.join(root, "durable");
  pack(permanent, "Durable");
  await start(permanent)["art:choose"]();
  assert.match(start()["art:read"]().tables.clubs, /Durable/);
  const previous = fs.readFileSync(setting, "utf8");
  await assert.rejects(start(profile)["art:choose"]());
  assert.equal(fs.readFileSync(setting, "utf8"), previous);
  fs.writeFileSync(setting, JSON.stringify({ folder: path.join(root, "broken") }));
  assert.match(start()["art:read"]().warning, /missing/);
});
test("supplemental local headshots require ID, name and DOB, never override a mapped image or guess a namesake", async () => {
  const { artFrom } = await import("../../src/renderer/sim/franchise/art.mts"),
    { fillLocalPhotos } = await import("../../src/renderer/sim/franchise/localPhotos.mts");
  const header = "game_id,first_name,last_name,birth_date,portrait_file",
    players = header + "\n1,June,Northern,2000-02-01,portraits/one.png\n2,Rae,West,2000-01-01,";
  const photos =
    header +
    ",provider,source_id,as_of\n1,June,Northern,2000-02-01,portraits/wrong.png,user,1,2026-12-30\n2,Rae,West,2000-01-01,portraits/two.png,user,2,2026-12-30";
  const get = (portraits, p = players) =>
    fillLocalPhotos(artFrom({ players: p }), { players: p, portraits }).faces;
  assert.equal(get(photos).get("junenorthern2000-02-01"), "portraits/one.png");
  assert.equal(get(photos).get("raewest2000-01-01"), "portraits/two.png");
  for (const bad of [
    photos.replace("Rae", "Ray"),
    photos.replace("2000-01-01", "2001-01-01"),
    photos.replace("two.png", "../2.png"),
    photos.replace("two.png", "one.png"),
    photos.replace("user,2", "user,1"),
  ])
    assert.equal(get(bad).size, 1);
  assert.equal(get(photos, players + "\n3,Rae,West,2000-01-01,").size, 1);
});

test("the local directory keeps two distinct players with a shared name and date, excluding blank mascots and avoiding guessed photos", async () => {
  const { localIndex } = await import("../../src/renderer/sim/franchise/localPhotos.mts");
  const { artFrom } = await import("../../src/renderer/sim/franchise/art.mts");
  const csv =
    "game_id,first_name,last_name,position,birth_date,team,league,portrait_file\n1,Jo,North,RW,2002-10-12,Red,AHL,one.png\n2,Jo,North,G,2002-10-12,,,two.png\n3,,,Mascot,2002-01-01,,,mask.png";
  const rows = localIndex(csv, artFrom({ players: csv }));
  assert.deepEqual(
    rows.map((r) => [r.id, r.team, r.photo]),
    [
      ["1", "Red", undefined],
      ["2", "", undefined],
    ],
  );
});
