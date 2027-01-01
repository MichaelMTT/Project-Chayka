const test = require("node:test");
const assert = require("node:assert/strict");
const x = Object.assign(
  {},
  ...[
    "draftEligibility",
    "create",
    "cohorts",
    "core",
    "hockeyWorld",
    "rosterDirectory",
    "affiliate",
  ].map((n) => require("../../src/renderer/sim/franchise/" + n + ".mts")),
);
const create = () =>
  x.openCohorts({
    ...x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 27953, games: 28 }),
    realCompetitions: true,
  });
test("only age-ready inferred senior entrants, without changing canonical draft years or sourced exceptions", () => {
  const l = create();
  const p = Object.values(l.players).find(
    (p) => p.status === "pool" && !p.real && p.nation === "FIN",
  );
  const age = { ...p, birth: "2008-09-02" };
  assert.equal(x.destination(l, age), undefined);
  assert.equal(x.firstDraft(age.birth), 2026);
  assert.equal(x.destination({ ...l, season: 2027 }, age).league, "Mestis");
  assert.equal(x.destination(l, { ...age, birth: "2008-09-01" }).league, "Mestis");
  assert.equal(x.destination(l, { ...age, birth: "2006-02-30" }), undefined);
  assert.equal(x.destination(l, { ...age, birth: "2005-01-01", nation: "USA" }), undefined);
  assert.equal(x.destination(l, { ...age, birth: "2010-12-31", nation: "USA" }).league, "USHL");
  const original = { id: "known", league: "Liiga", team: "HIFK", date: l.date };
  assert.deepEqual(x.destination(l, { ...age, real: true, worldOrigin: original }), original);
  const entries = x.directory(x.catalogue(l), l);
  for (const name of ["Mestis", "HockeyAllsvenskan", "Extraliga ledniho hokeje"]) {
    const e = entries.find((e) => e.name === name);
    for (const c of e.field.clubs) {
      assert.ok(c.players.length >= 20);
      assert.ok(c.players.every((row) => x.ageOn(row.birth, "2026-09-01") >= 18));
    }
  }
});
test("future depth imports preserve earlier identities and never duplicate a career player", () => {
  const l = create();
  l.season = 2033;
  const rows = (l) =>
    x
      .directory([x.missing("Mestis")], l)[0]
      .field.clubs.flatMap((c) => c.players)
      .filter((p) => !p.link);
  const before = rows(l);
  const next = rows({ ...l, regionalDepthFrom: l.season });
  const established = (p) => Number(p.id.split("/").at(-1)) < l.season;
  assert.deepEqual(before.filter(established), next.filter(established));
  assert.deepEqual(before, rows({ ...l, regionalDepthFrom: l.season + 1 }));
  l.season = 2045;
  const original = rows(l);
  l.regionalDepthFrom = 2033;
  const after = rows(l);
  assert.deepEqual(after, rows(JSON.parse(JSON.stringify(l))));
  assert.equal(new Set(after.map((p) => p.id)).size, after.length);
  const changed = after.filter((p, i) => p.name !== original[i].name);
  assert.ok(changed.length > 0 && changed.length < after.length / 4);
  for (const p of changed) {
    assert.match(p.name, /fictional/);
    assert.ok(!l.players[p.id]);
  }
});
