// J6: ceilings move for a reason until 24, and late rounds can surprise.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "season", "scale"].map((n) => import(f + n + ".mts")),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;

/** Many skaters of one age with the same ceiling, all with the user's club */
function group(x, { age = 20, potential = 82, status = "minors", count = 900 } = {}) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const list = Object.values(l.players)
    .filter((p) => p.position !== "G")
    .slice(0, count);
  l.players = Object.fromEntries(list.map((p) => [p.id, p]));
  l.stats = {};
  for (const p of list) {
    for (const k of Object.keys(p.ratings)) if (k !== "goaltending") p.ratings[k] = 64;
    Object.assign(p, { clubId: l.user, status, potential });
    p.birth = `${l.season - age}-07-01`;
  }
  return { l, list };
}

test("quick learners raise their ceiling over the years, others lose it", async () => {
  const x = await load(),
    { l, list } = group(x, { age: 19 });
  for (let y = 0; y < 5; y++, l.season++) {
    l.date = `${l.season}-09-10`;
    x.reconsider(l);
  }
  const of = (some) => mean(some.map(x.promise));
  const fast = of(list.filter((p) => x.learning(p) > 0.5)),
    rest = of(list.filter((p) => x.learning(p) < -0.5));
  // It was more than 6 while learning was the same every year. See J25.
  // Over ten seeds it was 4.2 to 6.5, 5.2 on average, with and without specialities (J27).
  assert.ok(fast - rest > 3 && fast - rest < 7, `${fast} against ${rest}`);
  assert.ok(Math.abs(mean(list.map(x.learning))) < 0.07, "it favours nobody on average");
});
test("a young player who hardly plays has a reason to fall, a regular has one to rise", async () => {
  const x = await load(),
    { l, list } = group(x, { status: "club" });
  const line = (p, gp) => (l.stats[p.id] = { playerId: p.id, gp, toi: 0 });
  list.forEach((p, i) => line(p, i % 2 ? 80 : 8));
  l.date = `${l.season + 1}-06-25`;
  const why = x.outlooks(l),
    says = (p, text) => why(p).some((r) => r.text === text);
  assert.ok(says(list[0], "hardly played") && !says(list[1], "hardly played"));
  assert.ok(says(list[1], "played regularly in the league"));
});
test("before enough games are played, nobody is blamed for not playing", async () => {
  const x = await load(),
    { l, list } = group(x, { status: "club" });
  l.stats[list[0].id] = { playerId: list[0].id, gp: 12, toi: 0 };
  assert.ok(
    !x
      .outlooks(l)(list[1])
      .some((r) => r.text === "hardly played"),
  );
});
test("after 24 a ceiling has no reasons to move", async () => {
  const x = await load(),
    { l, list } = group(x, { age: 27 });
  assert.ok(list.every((p) => x.outlooks(l)(p).length === 0));
});
test("the news at camp says why a player surprised", async () => {
  const x = await load(),
    { l } = group(x);
  l.date = `${l.season}-09-10`;
  x.reconsider(l);
  const note = l.news.find((m) => m.title === "Surprises at camp");
  assert.match(note.body, /Took a big step: .*learned quickly/);
  assert.match(note.body, /Behind where you hoped: .*learned slowly/);
});
test("late rounds bring regulars, and first-rounders can fail", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 9 });
  l.players = {};
  const round = new Map(),
    club = l.clubs.find((c) => c.id !== l.user).id;
  for (let c = 0; c < 20; c++) {
    const had = new Set(Object.keys(l.players));
    x.makeClass(l, 2026);
    Object.values(l.players)
      .filter((p) => !had.has(p.id))
      .sort((a, b) => x.promise(b) + x.quality(b) - x.promise(a) - x.quality(a))
      .forEach((p, i) => round.set(p.id, 1 + Math.floor(i / 32)));
  }
  const all = Object.values(l.players),
    best = new Map();
  for (const p of all) Object.assign(p, { status: "minors", clubId: club });
  for (let y = 2026; y < 2036; y++) {
    l.season = y;
    for (const [date, share] of Object.entries(x.growthDays(y))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    x.reconsider(l);
    for (const p of all) best.set(p.id, Math.max(best.get(p.id) ?? 0, x.overall(p)));
  }
  const regular = (from, to) => {
    const some = all.filter((p) => round.get(p.id) >= from && round.get(p.id) <= to);
    return some.filter((p) => best.get(p.id) >= 78).length / some.length;
  };
  assert.ok(regular(1, 1) > 0.65 && regular(1, 1) < 0.83, `round 1: ${regular(1, 1)}`);
  assert.ok(regular(3, 7) > 0.145, `rounds 3 to 7: ${regular(3, 7)}`);
});
