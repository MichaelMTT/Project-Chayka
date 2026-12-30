const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "storage", "look", "people", "coach", "art"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
const make = (x) => x.createLeague({ ...x.defaultConfig(), seed: 222, clubs: 8, playoffClubs: 4 });
test("#222 prospects keep their faces through reload, promotion and staff service", async () => {
  const x = await load(),
    l = make(x),
    before = JSON.stringify(l);
  const p = Object.values(l.players).find((p) => p.status === "pool"),
    member = l.staff[0];
  assert.ok(p);
  const photo = x.portraitOf(l, p),
    staff = x.staffPortrait(l, member);
  assert.ok(photo && staff);
  assert.equal(JSON.stringify(l), before);
  const copy = x.checkLeague(JSON.parse(before));
  assert.deepEqual(x.portraitOf(copy, copy.players[p.id]), photo);
  assert.deepEqual(x.staffPortrait(copy, copy.staff[0]), staff);
  const altered = {
    ...p,
    status: "club",
    clubId: l.user,
    nation: "SWE",
    potential: 99,
    name: "Renamed",
  };
  assert.deepEqual(x.portraitOf(l, altered).look, { ...photo.look, wears: "Team sweater" });
  assert.deepEqual(x.staffPortrait(l, { ...member, playerId: p.id }).look, photo.look);
  assert.equal(x.portraitOf(l, { ...p, real: true }), null);
  assert.equal(x.staffPortrait(l, { ...member, real: true }), null);
  assert.equal(x.portraitOf({ ...l, source: { kind: "import" } }, p), null);
  assert.equal(l.rng, copy.rng);
});
test("#222 creator restores the custom look, observes birthdays and rejects damaged edits", async () => {
  const x = await load(),
    l = make(x);
  const coach = {
    name: "  Morgan Test  ",
    nation: "CAN",
    birth: "1985-11-13",
    past: "junior",
    look: x.presets[2].look,
  };
  const made = x.beCoach(l, coach);
  const copy = x.checkLeague(JSON.parse(JSON.stringify(made)));
  assert.equal(copy.coach.name, "Morgan Test");
  assert.equal(l.rng, copy.rng);
  const s = copy.staff.find(x.isYou);
  assert.deepEqual(x.staffPortrait(copy, s).look, coach.look);
  assert.equal(x.ageAt(coach.birth, "2026-11-12"), 40);
  assert.equal(x.ageAt(coach.birth, "2026-11-13"), 41);
  assert.ok(JSON.stringify(copy.coach).length < 1000);
  const edit = x.beCoach(copy, { ...coach, look: x.presets[6].look });
  assert.equal(edit.staff.filter(x.isYou).length, 1);
  assert.equal(x.staffPortrait(edit, s).look.beard, "Full beard");
  edit.coach.look.width = 6;
  assert.throws(() => x.checkLeague(edit), /coach/);
});
test("#222 age details change independently of the base sculpt", async () => {
  const x = await load(),
    keys = Array.from({ length: 200 }, (_, i) => "222 p" + i);
  const looks = keys.map((k) => x.lookOf(k));
  assert.ok(looks.every(x.isLook));
  assert.ok(new Set(looks.map((l) => l.skin)).size >= 7);
  assert.equal(new Set(looks.map((l) => JSON.stringify(l))).size, 200);
  const a = x.presets[6].look;
  assert.equal(x.aged(a, 18, "x").beard, "None");
  assert.equal(x.aged(a, 20, "x").beard, "Stubble");
  assert.equal(x.aged(a, 80, "x").grey, 10);
  assert.equal(a.beard, "Full beard");
});
test("#222 custom photos require a unique full identity, never a name alone", async () => {
  const x = await load(),
    bio = { name: "Jo Test", birth: "1999-01-02" };
  const head = "first_name,last_name,birth_date,portrait_file\n";
  const row = "Jo,Test,1999-01-02,p/1.png";
  const file = (rows) => x.faceOf(x.artFrom({ players: head + rows.join("\n") }), bio);
  assert.equal(file([row, row]), "p/1.png");
  for (const bad of [
    ["Jo,Test,1999-01-03,p/1.png"],
    [row, "Jo,Test,1999-01-02,p/2.png"],
    [row, "Other,Name,1999-01-01,p/1.png"],
  ]) {
    assert.equal(file(bad), undefined);
    assert.equal(file(bad.reverse()), undefined);
  }
});
test("#222 audit refuses unsafe, missing and damaged files", async (t) => {
  const { lookAt } = await import("../../scripts/portrait-audit.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "portrait-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "bad.png"), "bad");
  assert.equal(lookAt(dir, "bad.png"), "damaged file");
  assert.equal(lookAt(dir, "missing.png"), "missing file");
  assert.equal(lookAt(dir, "../x.png"), "unsafe path");
});
test("#222 source audit separates league rows from exact matches and rejects incomplete identities", async () => {
  const x = await load();
  const { sourceCoverage } = await import("../../scripts/portrait-audit.mjs");
  const fields = ["league", "game_id", "first_name", "last_name", "birth_date", "portrait_file"];
  const lines = [
    "AHL,1,Jo,Test,2000-01-01,p/1.png",
    "AHL,1,Jo,Test,2000-01-01,p/1.png",
    "International,1,Jo,Test,2000-01-01,",
    "ECHL,2,Jo,Test,1999-01-01,p/2.png",
    "ECHL,3,Jo,Test,1999-01-01,",
    "AHL,4,Jo,Test,1999-02-29,p/4.png",
    "AHL,5,,Test,1998-01-01,p/5.png",
    "AHL,6,Kai,Test,1998-01-01,",
    "AHL,7,Dee,Test,1998-01-01,p/7.png",
    "AHL,8,Jay,Test,1998-01-01,p/8.png",
  ];
  const art = x.artFrom({ players: [fields.join(","), ...lines].join("\n") });
  const rows = lines.map((line) =>
    Object.fromEntries(line.split(",").map((v, i) => [fields[i], v])),
  );
  assert.equal(art.faces.size, 3);
  const { total, byLeague } = sourceCoverage(rows, art, (file) =>
    file === "p/1.png" ? "ok" : file === "p/7.png" ? "missing file" : "damaged file",
  );
  assert.deepEqual(total, {
    rows: 10,
    identities: 5,
    matched: 1,
    unnamed: 1,
    missing: 1,
    ambiguous: 1,
    invalid: 1,
    incomplete: 2,
  });
  assert.equal(byLeague.International.matched, 1);
  assert.equal(byLeague.ECHL.ambiguous, 1);
  assert.equal(byLeague.AHL.matched, 1);
});
