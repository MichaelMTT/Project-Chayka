const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(["art", "core", "create"].map((n) => import(f + n + ".mts")))),
  );
const clubs = (n, extra = "") =>
  "city,nickname,short,field,trim,division,logo_file\n" +
  Array.from({ length: n }, (_, i) =>
    [
      "Test",
      "Club " + i,
      "T" + i,
      "#204060",
      "#80c0f0",
      "Group " + (i >> 3),
      `logos/${i}.png`,
    ].join(),
  ).join("\n") +
  extra;

test("a folder's tables give logos, photos and flags", async () => {
  const x = await load();
  const art = x.artFrom({
    clubs: clubs(2),
    teams: "\uFEFFname,logo_file\nTest Club 0,old.png\nÉlan St. Mary,a/élan.png",
    players: "first_name,last_name,birth_date,portrait_file\nJosé,O'Test,2000-01-02,p/1.png",
    nations: "nation,flag_file\ncan,flags/a.png",
  });
  assert.equal(art.logos.get(x.plain("Test Club 0")), "logos/0.png");
  assert.equal(art.logos.get(x.plain("elan st mary")), "a/élan.png");
  assert.equal(art.flags.get("CAN"), "flags/a.png");
  assert.equal(x.faceOf(art, { name: "Jose O’Test", birth: "2000-01-02" }), "p/1.png");
  assert.equal(x.faceOf(art, { name: "José O'Test", birth: "2001-01-02" }), undefined);
});
test("unusable rows and paths outside the folder are left out", async () => {
  const x = await load();
  const bad = ["../a.png", "/a.png", "C:/a.png", "a\\b.png", "a.exe", "x/../../a.png"];
  const art = x.artFrom({
    clubs: clubs(1, "\nTest,Copy,T0,#204060,#80c0f0,G,\nTest,Colour,T9,red,#80c0f0,G,"),
    teams: "name,logo_file\n" + bad.map((b, i) => `Team ${i},${b}`).join("\n"),
  });
  assert.equal(art.clubs.length, 1);
  assert.equal(art.logos.size, 1);
  assert.deepEqual([...x.artFrom({}).logos], []);
});
test("smaller leagues take the first clubs of each division", async () => {
  const x = await load();
  const art = x.artFrom({ clubs: clubs(32) });
  assert.equal(x.looksFor(art, 32).length, 32);
  assert.deepEqual(
    x.looksFor(art, 8).map((c) => c.short),
    ["T0", "T1", "T8", "T9", "T16", "T17", "T24", "T25"],
  );
  assert.equal(x.looksFor(x.artFrom({ clubs: clubs(20) }), 16), null);
});
test("other clubs change names and colours only, and can be undone", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3 });
  x.tell(l, "Club", x.clubName(l.clubs[0]) + " win", "Against " + x.clubName(l.clubs[1]));
  const looks = x.looksFor(x.artFrom({ clubs: clubs(32) }), 8);
  const d = x.dress(l, looks);
  assert.equal(x.clubName(d.clubs[1]), "Test Club 1");
  assert.equal(d.news[0].title, "Test Club 0 win");
  assert.equal(d.news[0].body, "Against Test Club 1");
  assert.deepEqual([d.players, d.schedule, d.rng, d.user], [l.players, l.schedule, l.rng, l.user]);
  assert.deepEqual(x.dress(d, x.originalLooks(8)), l);
  assert.throws(
    () => x.dress({ ...l, source: { kind: "import", label: "" } }, looks),
    /its own|own/,
  );
});

test("local NHL identities survive uneven positions, scratches and affiliate assignments", async () => {
  const x = await load();
  const rows = ["first_name,last_name,league,team,position,jersey,birth_date,country_id,legend"];
  for (let i = 0; i < 32; i++)
    for (let j = 1; j <= 25; j++) {
      const pos = j <= 2 ? "G" : j <= 8 ? "LD" : "C";
      rows.push(
        [
          "Test" + i,
          "Player" + j,
          "NHL\u00ae",
          "Test Club " + i,
          pos,
          j,
          "2001-03-04",
          0,
          0,
        ].join(),
      );
    }
  rows.push(rows[1], "Old,Example,NHL,Test Club 0,C,50,1980-01-01,0,1");
  const art = x.artFrom({
    clubs: clubs(32),
    players: rows.join("\n"),
    nations: "nation,flag_file\nCAN,flags/f0.png",
    coaches: "team,first_name,last_name\nTest Club 0,Test,Coach",
  });
  const looks = x.looksFor(art, 8);
  const teams = x.localTeams(art, looks);
  const l = x.createLeague(
    { ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 12 },
    undefined,
    teams,
  );
  assert.equal(l.source.kind, "import");
  assert.equal(l.source.statement, undefined);
  assert.equal(l.staff[0].name, "Test Coach");
  for (const club of l.clubs) {
    assert.ok(club.lines);
    const all = Object.values(l.players).filter((p) => p.clubId === club.id);
    assert.equal(new Set(all.map((p) => p.number)).size, all.length);
    const names = all.filter((p) => p.name.startsWith("Test"));
    assert.equal(names.length, 25);
    assert.equal(names.filter((p) => p.status === "club").length, 23);
    assert.ok(names.every((p) => p.nation === "CAN" && p.name.endsWith("Player" + p.number)));
  }
  teams[0].players.shift();
  assert.equal(x.localTeams(art, looks), undefined);
});
