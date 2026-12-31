const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "storage",
        "look",
        "people",
        "coach",
        "art",
        "affiliate",
        "lines",
        "core",
        "importer",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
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
  assert.equal(photo.look.wears, "Suit");
  assert.equal(staff.look.wears, "Suit");
  assert.deepEqual(x.portraitOf(l, altered), photo);
  assert.deepEqual(x.portraitOf(l, { ...altered, status: "minors" }), photo);
  assert.deepEqual(x.staffPortrait(l, { ...member, playerId: p.id }), photo);
  const palette = Object.values(l.players).map((q) => {
    const portrait = x.portraitOf(l, q);
    const wears = q.contract && ["club", "minors"].includes(q.status) ? "Team sweater" : "Suit";
    assert.equal(portrait.look.wears, wears);
    const seed = l.config.seed + " " + q.id;
    const old = q.prospectFace
      ? x.prospectLook(seed, portrait.age)
      : x.aged(x.lookOf(seed, "Team sweater"), portrait.age, seed);
    assert.deepEqual(portrait.look, { ...old, wears });
    return [portrait.field, portrait.shirt, portrait.trim];
  });
  for (const column of [0, 1, 2]) assert.ok(new Set(palette.map((p) => p[column])).size >= 3);
  assert.equal(x.portraitOf(l, { ...p, real: true }), null);
  assert.equal(x.staffPortrait(l, { ...member, real: true }), null);
  const legacy = { ...l, source: { kind: "import" } };
  assert.equal(x.portraitOf(legacy, { ...p, prospectFace: undefined }), null);
  assert.deepEqual(x.portraitOf(legacy, p), photo);
  assert.equal(l.rng, copy.rng);
});
test("player sweaters follow pro assignments, not rights, staff jobs or subsequent trades", async () => {
  const x = await load(),
    l = make(x),
    [club, other] = l.clubs;
  Object.assign(club, { city: "Anaheim", nickname: "Ducks", field: "#ab1234", trim: "#ffcc11" });
  const p = Object.values(l.players).find(
    (p) => p.status === "club" && p.contract && p.clubId === club.id,
  );
  const nhl = x.portraitOf(l, p);
  assert.equal(nhl.field, club.field);
  assert.equal(nhl.trim, club.trim);
  const farm = { ...p, status: "minors" };
  const assigned = { ...l, players: { ...l.players, [p.id]: farm } };
  const ahl = x.portraitOf(assigned, farm);
  assert.equal(ahl.field, "#244aac");
  assert.equal(ahl.trim, "#f47a38");
  assert.deepEqual(ahl.look, nhl.look);
  const v = x.affiliateView(assigned);
  assert.deepEqual(x.portraitOf(v, v.players[p.id]), ahl);
  const moved = { ...p, clubId: other.id };
  assert.equal(x.portraitOf(l, moved).field, other.field);
  assert.deepEqual(x.portraitOf(l, moved, { field: club.field, trim: club.trim }), nhl);
  for (const status of ["rights", "pool", "retired", "free"]) {
    const off = x.portraitOf(l, {
      ...p,
      status,
      abroad: { team: "Bergtal Falcons", season: l.season, version: 1 },
    });
    assert.deepEqual(off.look, { ...nhl.look, wears: "Suit" });
  }
  assert.equal(x.staffPortrait(l, { ...l.staff[0], playerId: p.id }).look.wears, "Suit");
  assert.equal(x.portraitOf(l, { ...p, real: true }, ahl), null);
  assert.deepEqual(x.portraitOf(l, p), nhl);
});
test("#222 creator restores the custom look, observes birthdays and rejects damaged edits", async () => {
  const x = await load(),
    l = make(x);
  const coach = {
    name: "  Morgan Test  ",
    nation: "CAN",
    birth: "1985-11-13",
    past: "junior",
    look: { ...x.presets[2].look, wears: "Team sweater" },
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
  assert.equal(x.staffPortrait(edit, s).look.wears, "Suit");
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
const roundTrip = (v) => JSON.parse(JSON.stringify(v));
test("#222 schema 14 creator and AHL bench survive migration, switches and later coach edits", async () => {
  const x = await load();
  const l = x.beCoach(make(x), {
    name: "River Coach",
    birth: "1988-03-01",
    past: "defenseman",
    nation: "CAN",
    look: { ...x.presets[2].look, wears: "Team sweater" },
  });
  const v = x.affiliateView(l),
    lines = x.repairLines(v, x.clubOf(v, l.user)).lines;
  const player = x.roster(l, l.user, "minors")[0];
  const look = x.portraitOf(l, player).look;
  const old = roundTrip(l);
  const [g, ...rest] = old.affiliate.schedule;
  old.schema = 14;
  old.affiliate = { lines, stats: {}, schedule: [{ ...g, score: [3, 2], finish: "OT" }, ...rest] };
  const upgraded = x.checkLeague(roundTrip(old));
  assert.equal(upgraded.schema, 18);
  assert.deepEqual(upgraded.affiliate.benches[l.user].lines, roundTrip(lines));
  assert.deepEqual(upgraded.affiliate.schedule[0].result.score, [3, 2]);
  assert.deepEqual(upgraded.coach, old.coach);
  // File a new game after migration so the edit must preserve actual AHL season totals.
  const { recordFarm } = await import("../../src/renderer/sim/franchise/season.mts");
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const next = upgraded.affiliate.schedule.find(
    (g) => !g.result && [g.home, g.away].includes(upgraded.user),
  );
  const setup = x.affiliateSetup(upgraded, next);
  recordFarm(upgraded, next, await quickEngine.result(setup), setup);
  assert.ok(Object.keys(upgraded.affiliate.stats).length);
  const edited = x.beCoach(upgraded, {
    ...upgraded.coach,
    name: "Lake Coach",
    look: x.presets[5].look,
  });
  const loaded = x.checkLeague(roundTrip(edited));
  assert.deepEqual(loaded.affiliate, roundTrip(upgraded.affiliate));
  assert.equal(loaded.rng, old.rng);
  assert.deepEqual(loaded.coach.look, x.presets[5].look);
  assert.equal(loaded.staff.filter(x.isYou).length, 1);
  const farm = x.affiliateView(loaded);
  assert.deepEqual(x.portraitOf(farm, farm.players[player.id]).look, look);
  assert.deepEqual(x.portraitOf(loaded, loaded.players[player.id]).look, look);
  assert.equal(x.mainOf(farm), loaded);
  const bad = roundTrip(loaded);
  bad.players[player.id].real = "yes";
  assert.throws(() => x.checkLeague(bad), /real person/);
});
test("#222 imported affiliate photos follow the person, while new prospects keep their generated look", async () => {
  const x = await load(),
    made = make(x);
  const input = x.rosterFileFrom(made);
  delete input.players[0].birth;
  const checked = x.readRosterFile(JSON.stringify(input), "custom.json");
  const l = x.leagueFromFile(made.config, checked, checked.file.clubs[0].short);
  const p = x.roster(l, l.user, "minors").find((p) => p.real);
  assert.ok(p);
  const art = x.artFrom({
    players:
      "first_name,last_name,birth_date,portrait_file,league\n" +
      p.name.replace(" ", ",") +
      "," +
      p.birth +
      ",p/test.png,International",
  });
  const guessed = Object.values(l.players).find((player) => player.estimatedBirth);
  assert.ok(guessed);
  const namesake = { ...guessed, name: p.name, birth: p.birth };
  assert.equal(x.faceOf(art, namesake), undefined);
  assert.equal(x.rosterFileFrom(l).players[0].birth, undefined);
  const farm = x.affiliateView(l);
  assert.equal(x.faceOf(art, farm.players[p.id]), "p/test.png");
  assert.equal(x.portraitOf(farm, farm.players[p.id]), null);
  const prospect = Object.values(l.players).find((p) => p.status === "pool");
  const photo = x.portraitOf(l, prospect);
  assert.ok(photo);
  const restored = x.checkLeague(roundTrip(l));
  assert.equal(restored.players[p.id].real, true);
  assert.equal(restored.players[guessed.id].estimatedBirth, true);
  assert.deepEqual(x.portraitOf(restored, restored.players[prospect.id]), photo);
  assert.equal(restored.rng, l.rng);
});

test("generated classes retain identity through birthdays, rights and trades without advancing the RNG", async () => {
  const x = await load(),
    l = make(x);
  const original = Object.values(l.players).filter((p) => p.status === "pool");
  x.makeClass(l, l.season + 1);
  const prospects = Object.values(l.players).filter((p) => p.status === "pool");
  assert.equal(prospects.length, original.length * 2);
  assert.ok(prospects.every((p) => p.prospectFace === 1 && !p.real));
  assert.ok(
    Object.values(l.players)
      .filter((p) => p.status !== "pool")
      .every((p) => !p.prospectFace),
  );
  const snapshot = JSON.stringify(l);
  const faces = prospects.map((p) => x.portraitOf(l, p).look);
  assert.ok(faces.every((face) => x.isLook(face) && face.wears === "Suit"));
  assert.equal(new Set(faces.map((face) => JSON.stringify(face))).size, faces.length);
  for (const field of ["skin", "hair", "eyeColor", "brow", "width", "jaw", "noseWidth"])
    assert.ok(new Set(faces.map((face) => face[field])).size >= 4, field);
  assert.equal(JSON.stringify(l), snapshot);
  const p = original[0],
    [home, away] = l.clubs;
  const signed = Object.values(l.players).find((q) => q.contract);
  const rights = { ...p, clubId: home.id, status: "rights" };
  const pro = { ...rights, status: "club", contract: signed.contract };
  const first = x.portraitOf(l, p);
  assert.deepEqual(x.portraitOf(l, rights), first);
  const next = x.portraitOf(l, pro);
  assert.deepEqual(next.look, { ...first.look, wears: "Team sweater" });
  assert.equal(next.field, home.field);
  const traded = x.portraitOf(l, { ...pro, clubId: away.id });
  assert.equal(traded.field, away.field);
  assert.deepEqual(traded.look, next.look);
  const older = x.portraitOf(
    { ...l, date: String(Number(l.date.slice(0, 4)) + 12) + l.date.slice(4) },
    pro,
  );
  assert.equal(older.age, next.age + 12);
  for (const field of [
    ...Object.keys(x.sliders),
    "hair",
    "hairColor",
    "eyeColor",
    "skin",
    "mix",
    "brow",
  ])
    assert.deepEqual(older.look[field], next.look[field]);
  assert.equal(x.portraitOf(l, { ...pro, real: true }), null);
  const old = x.portraitOf(l, { ...p, prospectFace: undefined });
  const key = l.config.seed + " " + p.id;
  assert.deepEqual(old.look, x.aged(x.lookOf(key), old.age, key));
});
