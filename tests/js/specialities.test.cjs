// J27: everyone on a staff has a strength and a weakness, and the league gains nothing from it.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "medical", "scouting", "specialities", "staff"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const roles = ["Head coach", "Assistant coach", "Goalie coach", "Scout", "Trainer"];
const league = (x, seed = 5) => x.createLeague({ ...x.defaultConfig(), seed });
const one = (l, role) => l.staff.find((s) => s.clubId === l.user && s.role === role);
/** Looks for an id with this strength and weakness and gives it to the person */
function make(x, l, s, strong, weak) {
  for (let i = 0; i < 5000; i++) {
    s.id = "t" + i;
    const at = x.specialOf(l, s);
    if (at.strong === strong && (!weak || at.weak === weak)) return s;
  }
  throw Error(`nobody is ${strong} and ${weak}`);
}

test("a strength and a weakness are different, stay the same and cover every area alike", async () => {
  const x = await load(),
    l = league(x);
  for (const role of roles) {
    const areas = x.areasOf(role),
      strong = {},
      weak = {},
      n = 6000;
    for (let i = 0; i < n; i++) {
      const s = { id: "s" + i, role, rating: 66 },
        at = x.specialOf(l, s);
      assert.notEqual(at.strong, at.weak);
      assert.deepEqual(x.specialOf(l, s), at);
      strong[at.strong] = (strong[at.strong] ?? 0) + 1;
      weak[at.weak] = (weak[at.weak] ?? 0) + 1;
    }
    for (const a of areas)
      for (const book of [strong, weak])
        assert.ok(Math.abs(book[a] / n - 1 / areas.length) < 0.03, `${role}, ${a}: ${book[a]}`);
  }
});
test("for every kind of player strengths and weaknesses even out", async () => {
  const x = await load(),
    l = league(x);
  const kinds = [
    ["Head coach", "C", 18],
    ["Head coach", "LD", 18],
    ["Assistant coach", "RW", 23],
    ["Goalie coach", "G", 19],
    ["Goalie coach", "G", 24],
  ];
  for (const [role, position, age] of kinds) {
    const on = x.lessons({ position }, age);
    const all = Array.from({ length: 6000 }, (_, i) =>
      x.skillOf(l, { id: "s" + i, role, rating: 66 }, on),
    );
    assert.ok(Math.abs(mean(all) - 66) < 0.4, `${role}, ${position}, ${age}: ${mean(all)}`);
    assert.equal(Math.max(...all), 66 + x.EDGE);
    assert.equal(Math.min(...all), 66 - x.EDGE);
  }
});
test("a coach who suits the players can beat a better one", async () => {
  const x = await load(),
    l = league(x);
  const s = one(l, "Head coach");
  one(l, "Assistant coach").rating = x.AVERAGE;
  make(x, l, one(l, "Assistant coach"), "players from 20", "teenagers");
  const raises = (rating, strong, weak) => {
    s.rating = rating;
    make(x, l, s, strong, weak);
    return x.ceilingFrom(l, l.user, false, ["defensemen", "players from 20"]);
  };
  assert.ok(raises(70, "defensemen", "teenagers") > raises(75, "teenagers", "defensemen"));
});
test("an empty post is a stand-in without a speciality", async () => {
  const x = await load(),
    l = league(x);
  l.staff = l.staff.filter((s) => s.clubId !== l.user);
  for (const role of roles)
    for (const a of x.areasOf(role)) assert.equal(x.skillAt(l, l.user, role, [a]), x.STAND_IN);
  assert.equal(x.sight(l, l.user, 60)({ position: "C" }), 60);
});
test("a trainer who judges injuries well gives a narrower window", async () => {
  const x = await load(),
    l = league(x);
  const s = one(l, "Trainer"),
    p = Object.values(l.players).find((q) => q.clubId === l.user);
  p.injury = { description: "Knee injury", until: x.addDays(l.date, 60), days: 60 };
  const width = () => x.daysBetween(...x.medical(l, p).main.window);
  make(x, l, s, "injury estimates");
  const good = width();
  make(x, l, s, "recovery", "injury estimates");
  assert.ok(good < width());
});
test("a scout's opinion is worth more where he is strong, and he is no faster there", async () => {
  const x = await load();
  const seen = (strong, weak) => {
    const l = league(x);
    const s = one(l, "Scout");
    l.staff = l.staff.filter((q) => q === s || q.role !== "Scout");
    make(x, l, s, strong, weak);
    x.scoutDay(l);
    return { l, s, coverage: Object.values(l.scouting.knowledge) };
  };
  const a = seen("goalies", "forwards"),
    b = seen("forwards", "goalies");
  assert.deepEqual(a.coverage, b.coverage);
  for (const { l, s } of [a, b])
    for (const [id, views] of Object.entries(l.scouting.views)) {
      const on = x.viewing(l.players[id]);
      for (const v of Object.values(views)) assert.equal(v[6], x.skillOf(l, s, [on]));
    }
});
test("the page counts how a person suits the user's own players", async () => {
  const x = await load(),
    l = league(x);
  const s = one(l, "Goalie coach");
  s.rating = 70;
  const own = Object.values(l.players).filter((p) => p.clubId === l.user && p.position === "G");
  for (const p of own) p.birth = `${l.season - 20}-01-01`;
  make(x, l, s, "goalies under 23");
  assert.equal(x.worthOf(l, s).teach, 78);
  assert.match(x.specialText(l, s), /^Better with goalies under 23, weaker with goalies from 23$/);
  const says = x.brings(s.role, x.worthOf(l, s), x.AVERAGE).join();
  assert.ok(says.includes("0.04 goals against"), "games use the plain rating: " + says);
  assert.ok(says.includes("% growth"));
  for (const p of own) p.birth = `${l.season - 30}-01-01`;
  assert.deepEqual(x.worthOf(l, s), { ...x.plain(70) });
});
