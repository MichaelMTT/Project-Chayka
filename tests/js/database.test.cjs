// The choice of outside leagues: sizes, depth, and what a career shows because of it
const test = require("node:test"),
  assert = require("node:assert/strict");
const at = (f) => require("../../src/renderer/sim/franchise/" + f + ".mts");
const d = at("database"),
  w = at("hockeyWorld");
const { createLeague, defaultConfig } = at("create");
const { checkLeague } = at("storage");
const { backgroundSeason } = at("backgroundRounds");
const tables = {
  teams: "team_id,name,league\n1,Canada,International\n2,USA,International",
  players:
    "game_id,team,league,first_name,last_name,birth_date,position\n1,Canada,International,Test,Player,2005-01-02,C",
};
const career = (database) =>
  Object.assign(
    createLeague({ ...defaultConfig(), seed: 7, clubs: 8, playoffClubs: 4, games: 28 }),
    { realCompetitions: true, unofficialLeagues: true },
    database && { database },
  );
const list = w.available(career(), { tables });
const id = (name) => list.find((e) => e.name === name).id;
const locals = (l) =>
  w
    .catalogue(l, { tables })
    .filter((e) => e.kind === "local")
    .map((e) => e.name)
    .sort();

test("a career without a choice loads everything, as before", () => {
  assert.deepEqual(locals(career()), ["International", "Mestis", "NCAA", "USHL"]);
  assert.equal(d.sizeOf(list, undefined), "Large");
});
test("each size is what it says, and is recognized again", () => {
  assert.deepEqual(locals(career(d.preset(list, "Minimal"))), []);
  assert.deepEqual(locals(career(d.preset(list, "Small"))), ["NCAA", "USHL"]);
  assert.equal(
    d.depthOf(
      list.find((e) => e.name === "International"),
      d.preset(list, "Medium"),
    ),
    "results",
  );
  for (const s of d.sizes) assert.equal(d.sizeOf(list, d.preset(list, s)), s);
  const own = d.withDepth(list, undefined, [id("NCAA")], "off");
  assert.equal(d.sizeOf(list, own), "Custom");
  assert.deepEqual(locals(career(own)), ["International", "Mestis", "USHL"]);
});
test("results only keeps the same results and leaves out the names", () => {
  const l = career(d.withDepth(list, undefined, [id("International")], "results"));
  l.date = "2027-03-28";
  const e = w.findLeague(w.catalogue(l, { tables }), id("International"));
  const view = w.seasonView(l, e);
  assert.deepEqual(view.people, []);
  assert.ok(view.played > 0);
  const full = w.available(career(), { tables }).find((x) => x.id === e.id);
  assert.deepEqual(
    view.table.map((r) => [r.id, r.pts, r.gf]),
    backgroundSeason(l, full.field).table.map((r) => [r.team, r.pts, r.gf]),
  );
});
test("a league without named players cannot be deeper than results", () => {
  const data = d.withDepth(list, {}, [id("NCAA")], "full");
  assert.deepEqual(data, { [id("NCAA")]: "results" });
  assert.equal(d.totals(list, data).players, 0);
  assert.equal(d.totals(list, undefined).players, 1);
  assert.equal(d.totals(list, data).games, (34 * 62) / 2);
});
test("a league that is off is not called missing", () => {
  const names = w.catalogue(career({}), { tables }).map((e) => e.id);
  assert.ok(!names.includes("missing:NCAA"));
  assert.ok(names.includes("main") && names.includes("affiliate") && names.includes("cup"));
});
test("the choice is saved, checked, and left out of older careers", () => {
  const l = career(d.preset(list, "Small"));
  assert.deepEqual(checkLeague(JSON.parse(JSON.stringify(l))).database, l.database);
  assert.ok(!("database" in checkLeague(JSON.parse(JSON.stringify(career())))));
  for (const bad of [[], "all", { x: "off" }, { x: 1 }, null])
    assert.throws(() => checkLeague({ ...career(), database: bad }), /choice of leagues/);
});

test("the league selection and calendar survive both pre-camp and camp upgrades", () => {
  const { startPreseason } = at("preseason");
  for (const schema of [16, 17]) {
    for (const selection of [undefined, d.preset(list, "Small")]) {
      const original = career(selection);
      const expected = JSON.parse(
        JSON.stringify(schema === 16 ? original : startPreseason(original)),
      );
      const saved = structuredClone(expected);
      saved.schema = schema;
      const first = checkLeague(saved);
      assert.equal(first.schema, 18);
      assert.deepEqual(JSON.parse(JSON.stringify(first)), expected);
      assert.deepEqual(checkLeague(JSON.parse(JSON.stringify(first))), first);
      assert.throws(
        () => checkLeague({ ...saved, schema, database: { x: "corrupt" } }),
        /choice of leagues/,
      );
    }
  }
});
