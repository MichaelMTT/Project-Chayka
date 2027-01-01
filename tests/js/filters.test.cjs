const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../../src/renderer/sim/franchise/filters.mts");
const row = (name, position, age, price) => ({ p: { name, position }, age, price });
const list = [
  row("Élan Côté", "C", 21, 1),
  row("Bo Dahl", "LW", 25, 5),
  row("Cal Ek", "LD", 25, 2),
  row("Dan Frost", "G", 33, 5),
];
const ids = (r) => r.rows.map((x) => x.p.name.split(" ")[0]);
const kit = (byPosition) => ({
  search: (r) => r.p.name,
  facets: [
    byPosition(),
    {
      key: "age",
      label: "Age",
      any: "Any age",
      choices: [{ id: "u30", name: "Under 30", fits: (r) => r.age < 30 }],
    },
  ],
  quick: [{ key: "cheap", name: "Cheap", title: "", fits: (r) => r.price < 3 }],
});
test("every filter narrows the list, and none is left out or turned into a choice", async () => {
  const { sift, byPosition } = await load();
  const k = kit(byPosition);
  const run = (picked) => ids(sift(list, k, picked));
  assert.equal(run({}).length, 4);
  assert.deepEqual(run({ position: "F" }), ["Élan", "Bo"]);
  assert.deepEqual(run({ position: "F", cheap: "yes" }), ["Élan"]);
  assert.deepEqual(run({ position: "G", age: "u30" }), []);
  assert.deepEqual(run({ search: " elan cote " }), ["Élan"]);
});
test("a count says what a choice would leave with the other filters as they are", async () => {
  const { sift, byPosition } = await load();
  const k = kit(byPosition);
  for (const picked of [{}, { age: "u30" }, { cheap: "yes" }, { position: "D", cheap: "yes" }]) {
    const f = sift(list, k, picked);
    for (const id of ["F", "C", "D", "G"])
      assert.equal(f.left("position", id), sift(list, k, { ...picked, position: id }).rows.length);
    assert.equal(f.left("cheap", "yes"), sift(list, k, { ...picked, cheap: "yes" }).rows.length);
  }
});
test("an empty list knows which filter to drop", async () => {
  const { sift, byPosition } = await load();
  const f = sift(list, kit(byPosition), { position: "G", age: "u30" });
  assert.deepEqual(
    f.active.map((a) => [a.key, a.name, a.hides]),
    [
      ["position", "Goalies", 3],
      ["age", "Under 30", 1],
    ],
  );
});
test("a list can start filtered, and a choice it does not know counts as none", async () => {
  const { sift, byPosition } = await load();
  const k = kit(byPosition);
  k.facets[1].usual = "u30";
  assert.deepEqual([sift(list, k, {}).rows.length, sift(list, k, {}).active.length], [3, 0]);
  const all = sift(list, k, { age: "" });
  assert.deepEqual([all.rows.length, all.active[0].name], [4, "Any age"]);
  assert.equal(sift(list, k, { position: "gone" }).rows.length, 3);
});
test("in a real league: your club comes first, and the role is the one shown elsewhere", async () => {
  const { x } = await require("../fixtures/shortBracket.cjs")();
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 16,
    playoffClubs: 8,
    games: 60,
    seed: 5,
  });
  const { clubsOf, byRole, sift } = await load();
  const names = clubsOf(l);
  assert.equal(names[0].id, l.user);
  assert.deepEqual(
    names.slice(1).map((c) => c.name),
    names
      .slice(1)
      .map((c) => c.name)
      .sort((a, b) => a.localeCompare(b)),
  );
  const rows = Object.values(l.players)
    .filter((p) => p.status === "free")
    .map((p) => ({ p }));
  const dress = sift(rows, { facets: [byRole(l)] }, { role: "in" });
  assert.ok(rows.length);
  assert.equal(dress.rows.length, 0, "Free agents without public evidence have no confirmed role");
  const p = Object.values(l.players).find(
    (p) => p.clubId && p.clubId !== l.user && p.status === "club" && p.position === "C",
  );
  const facets = () => byRole(l).choices.map((c) => c.fits({ p }));
  assert.deepEqual(facets(), [false, false, false]);
  l.stats[p.id] = { season: l.season, playoffs: false, gp: 32, toi: 32 * 22 * 60, g: 18, a: 31 };
  const expected = facets();
  assert.ok(expected.some(Boolean));
  for (const value of [40, 99]) {
    for (const key of Object.keys(p.ratings)) p.ratings[key] = value;
    assert.deepEqual(facets(), expected);
  }
});
