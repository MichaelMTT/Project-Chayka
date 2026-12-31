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
    )(
      art,
      (k) =>
        k === "electron"
          ? electron
          : k === "./chayka-art-pack.cjs"
            ? require("../../src/main/chayka-art-pack.cjs")
            : require(k),
      {
        execPath: path.join(current, "Project Chayka.exe"),
      },
    );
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

test("selected NHL metadata persists and a damaged refresh uses the last valid local snapshot", async (t) => {
  const { root, parent, pack, start, setting } = harness(t);
  const { digest } = require("../../src/main/chayka-art-pack.cjs");
  const metadata = path.join(root, "metadata");
  fs.mkdirSync(metadata);
  const save = (stamp, asOf, players) => {
    const payload = { schema: 1, provider: "nhl-api", league: "NHL", clubs: [], players };
    const sha256 = digest(payload);
    const file = path.join(metadata, "nhl-pack-v1-" + stamp + "-" + sha256 + ".json");
    fs.writeFileSync(
      file,
      JSON.stringify({ manifest: { schema: 1, sha256, createdAt: asOf }, payload }),
    );
    return file;
  };
  const player = {
    nhlId: 1,
    observations: [
      {
        kind: "roster",
        name: "Test Player",
        birthDate: "2001-01-01",
        headshot: "https://example.test/a.png",
      },
    ],
  };
  save("20261230000000000", "2026-12-30T00:00:00Z", [player]);
  const art = pack(parent, "Shared");
  const linked = await start(metadata)["art:nhl"](null, "choose");
  assert.equal(linked.nhl.asOf, "2026-12-30");
  assert.equal(linked.name, path.basename(art));
  assert(!JSON.stringify(linked.nhl).includes("https"));
  assert.equal(start()["art:read"]().nhl.players.length, 1);
  const next = save("20261231000000000", "2026-12-31T00:00:00Z", [player]);
  assert.equal((await start()["art:nhl"](null, "refresh")).nhl.asOf, "2026-12-31");
  fs.writeFileSync(next, "partial");
  assert.equal((await start()["art:nhl"](null, "refresh")).nhl.asOf, "2026-12-30");
  await assert.rejects(start(root)["art:nhl"](null, "choose"), /verified/);
  await start()["art:choose"]();
  assert.equal(JSON.parse(fs.readFileSync(setting)).nhlFolder, metadata);
  const disconnected = await start()["art:nhl"](null, "forget");
  assert.equal(disconnected.nhl, undefined);
  assert.equal(disconnected.name, path.basename(art));
});

test("normalized names, verified birth corrections and explicit NHL aliases reuse only unambiguous local art", async () => {
  const { artFrom, faceOf } = await import("../../src/renderer/sim/franchise/art.mts");
  const { matchNhlPhotos } = await import("../../src/renderer/sim/franchise/nhlPhotos.mts");
  const csv =
    "game_id,first_name,last_name,birth_date,portrait_file\n27422,Test,Corrected,2007-04-18,portraits/a.png\n101,José,Local,2000-01-01,portraits/b.png\n102,James,River,2000-01-01,portraits/c.png\n103,Jamie,Namesake,2000-01-01,portraits/d.png\n104,Jamie,Namesake,2000-01-01,portraits/e.png";
  const portraits =
    "game_id,first_name,last_name,birth_date,portrait_file,provider,source_id,as_of\n102,James,River,2000-01-01,portraits/c.png,nhl-api,3,2026-12-29";
  const art = artFrom({ players: csv });
  const players = [
    { nhlId: 1, name: "Test Corrected", birthDate: "2007-04-19" },
    { nhlId: 2, name: "Jose Local", birthDate: "2000-01-01" },
    { nhlId: 3, name: "Jim River", birthDate: "2000-01-01" },
    { nhlId: 4, name: "Jamie Namesake", birthDate: "2000-01-01" },
  ];
  assert.equal(
    matchNhlPhotos(art, csv, { asOf: "2026-12-31", sha256: "fixture", players }, portraits).photos,
    3,
  );
  assert.equal(faceOf(art, { name: "Test Corrected", birth: "2007-04-19" }), "portraits/a.png");
  assert.equal(faceOf(art, { name: "Jim River", birth: "2000-01-01" }), "portraits/c.png");
  assert.equal(faceOf(art, { name: "Jamie Namesake", birth: "2000-01-01" }), undefined);
});

test("pack bindings require the selected roster identity and preserve existing mappings", async () => {
  const { artFrom, faceOf, photoKey } = await import("../../src/renderer/sim/franchise/art.mts");
  const { matchNhlPhotos } = await import("../../src/renderer/sim/franchise/nhlPhotos.mts");
  const csv =
    "game_id,first_name,last_name,birth_date,portrait_file\n12,James,Test,1999-05-06,portraits/real.png";
  const nhl = {
    asOf: "2026-12-31",
    sha256: "fixture",
    players: [{ nhlId: 42, name: "Jim Test", birthDate: "1999-05-06" }],
    localBindings: [
      {
        nhlId: 42,
        gameId: "12",
        originalKey: photoKey({ first_name: "James", last_name: "Test", birth_date: "1999-05-06" }),
      },
    ],
  };
  const alias = { name: "Jim Test", birth: "1999-05-06" };
  const art = artFrom({ players: csv });
  assert.equal(matchNhlPhotos(art, csv, nhl).photos, 1);
  assert.equal(faceOf(art, alias), "portraits/real.png");
  for (const altered of [
    csv.replace("James", "Jerry"),
    csv.replace("1999-05-06", "1999-05-07"),
    csv.replace("12,", "13,"),
  ]) {
    const other = artFrom({ players: altered });
    assert.equal(matchNhlPhotos(other, altered, nhl).photos, 0);
    assert.equal(faceOf(other, alias), undefined);
  }
});
