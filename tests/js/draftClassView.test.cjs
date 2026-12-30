// J9: draft classes differ in strength and position, and the game says how without giving ratings away.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "draftClass", "scouting", "subjects"].map((n) => import(f + n + ".mts")),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const spread = (a) => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2)));
/** Runs `each` on many classes, one at a time in the same league */
function classes(x, count, each, clubs) {
  const l = x.createLeague({
    ...x.defaultConfig(),
    ...(clubs && { clubs, playoffClubs: 4, games: 28 }),
    seed: 21,
  });
  return Array.from({ length: count }, () => {
    l.players = {};
    x.makeClass(l, 2026);
    return each(l);
  });
}

test("the first round of a class leans to a position more than chance would", async () => {
  const x = await load();
  const defenders = classes(x, 300, (l) => {
    const top = x.prospects(l).sort((a, b) => b.potential - a.potential);
    return mean(top.slice(0, 32).map((p) => Number(x.group(p.position) === "D")));
  });
  const share = mean(defenders),
    chance = Math.sqrt((share * (1 - share)) / 32);
  assert.ok(spread(defenders) > chance * 1.3, `${spread(defenders)} against ${chance}`);
  assert.ok(share > 0.27 && share < 0.38, `${share}`);
});
test("classes differ in strength, and the average class stays the same", async () => {
  const x = await load();
  const good = classes(x, 300, (l) => x.prospects(l).filter((p) => p.potential >= 85).length);
  assert.ok(spread(good) > 6.7, `spread ${spread(good)}`);
  assert.ok(mean(good) > 22.5 && mean(good) < 27, `mean ${mean(good)}`);
});
test("strong and weak are each said of about a fifth of the classes, also with few clubs", async () => {
  const x = await load();
  for (const clubs of [undefined, 16]) {
    const views = classes(x, 300, (l) => x.classView(l), clubs);
    const share = (of, word) => mean(views.map((v) => Number(of(v) === word)));
    for (const of of [(v) => v.top, (v) => v.depth, (v) => v.positions[2].word])
      for (const word of ["Strong", "Weak"]) {
        const s = share(of, word);
        assert.ok(s > 0.08 && s < 0.38, `${clubs ?? 32} clubs, ${word}: ${s}`);
      }
  }
});
test("the text names positions, no player and no rating", async () => {
  const x = await load();
  const v = (top, depth, words) => ({
    top,
    depth,
    positions: ["Centres", "Wingers", "Defensemen", "Goalies"].map((name, i) => ({
      name,
      word: words[i],
    })),
  });
  assert.equal(
    x.classText(v("Strong", "Usual", ["Strong", "Usual", "Strong", "Weak"])),
    "Strong at the top, with the usual depth. Many good centres and defensemen, few good goalies.",
  );
  assert.equal(
    x.classText(v("Usual", "Weak", ["Usual", "Usual", "Usual", "Usual"])),
    "An ordinary first round, with little depth.",
  );
  classes(x, 20, (l) => assert.doesNotMatch(x.classText(x.classView(l)), /\d/));
});
test("the description stays the same while the draft goes on, and its message opens the Draft page", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 4 });
  const before = x.classView(l);
  l.draft = { order: l.clubs.map((c) => c.id), made: [] };
  const after = x.runDraft(l, true);
  assert.ok(x.prospects(after).length < x.prospects(l).length);
  assert.deepEqual(x.classView(after), before);
  assert.deepEqual(
    x.subjectOf(l, {
      id: 1,
      date: l.date,
      kind: "Scouting",
      title: "The 2027 draft class",
      body: "",
    }),
    { kind: "page", page: "Draft" },
  );
  l.players = {};
  assert.equal(x.classView(l), null);
});
