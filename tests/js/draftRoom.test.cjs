// J32: a board for every scout, where they disagree, and what each club will need.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "draftRoom", "scouting", "scoutViews"].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 5) => {
  const l = x.createLeague({ ...x.defaultConfig(), seed });
  l.scouting.views = {};
  return l;
};
/** Writes an opinion as if the scout had watched the prospect */
const opine = (l, s, p, peak, now = 60) => {
  (l.scouting.views[p.id] ??= {})[s.id] = [l.date, l.date, now, peak, 0, 1, s.rating, 40];
  l.scouting.knowledge[p.id] = 40;
};

test("every scout has a board of the prospects they watched, best first", async () => {
  const x = await load(),
    l = league(x),
    [a, b] = x.scoutsOf(l),
    pool = x.prospects(l).slice(0, 4);
  [70, 90, 80].forEach((v, i) => opine(l, a, pool[i], v));
  opine(l, b, pool[0], 88);
  const at = x.scoutBoards(l);
  assert.deepEqual(
    pool.slice(0, 3).map((p) => at.get(p.id).by[a.id].rank),
    [3, 1, 2],
  );
  assert.equal(at.get(pool[0].id).by[b.id].rank, 1);
  assert.equal(at.get(pool[1].id).by[b.id], undefined);
  assert.equal(at.has(pool[3].id), false);
  // One opinion is no disagreement.
  assert.equal(at.get(pool[1].id).apart, null);
  assert.equal(at.get(pool[0].id).apart, 18);
});

test("a scout can stand alone, above or below the others", async () => {
  const x = await load(),
    l = league(x),
    scouts = x.scoutsOf(l),
    pool = x.prospects(l);
  assert.equal(scouts.length, 3);
  const say = (p, peaks) => {
    peaks.forEach((v, i) => opine(l, scouts[i], p, v));
    return x.scoutBoards(l).get(p.id);
  };
  assert.deepEqual(say(pool[0], [90, 78, 76]).alone, { scoutId: scouts[0].id, higher: true });
  assert.deepEqual(say(pool[1], [85, 86, 70]).alone, { scoutId: scouts[2].id, higher: false });
  assert.equal(say(pool[2], [80, 79, 77]).alone, null);
  assert.equal(say(pool[3], [90, 84, 78]).alone, null);
  // A scout who left takes the board along, and a hidden rating changes nothing.
  l.staff = l.staff.filter((s) => s !== scouts[2]);
  const before = JSON.stringify([...x.scoutBoards(l)]);
  assert.equal(x.scoutBoards(l).get(pool[1].id).apart, 1);
  for (const p of pool) p.potential = 99;
  assert.equal(JSON.stringify([...x.scoutBoards(l)]), before);
});

test("a career with the older kind of reports has no boards", async () => {
  const x = await load(),
    l = league(x);
  delete l.scouting.views;
  l.scouting.knowledge = { [x.prospects(l)[0].id]: 50 };
  assert.equal(x.scoutBoards(l).size, 0);
});

test("a quarter of the clubs is thin and a quarter deep at every position", async () => {
  const x = await load(),
    l = league(x),
    all = x.needs(l);
  assert.equal(all.size, l.clubs.length);
  for (const [i, spot] of x.spots.entries()) {
    const list = [...all.values()].map((n) => n[i]);
    assert.ok(list.every((n) => n.spot === spot && n.why.length));
    for (const level of ["Thin", "Deep"])
      assert.equal(list.filter((n) => n.level === level).length, Math.round(l.clubs.length / 4));
    assert.equal(new Set(list.map((n) => n.place)).size, l.clubs.length);
  }
});

test("a trade changes the needs, and so do age and contracts", async () => {
  const x = await load(),
    l = league(x);
  const at = (spot) => x.needsOf(l, l.user).find((n) => n.spot === spot);
  const goalies = x.roster(l, l.user).filter((p) => p.position === "G");
  // The user's goalies are the best and youngest anywhere.
  for (const p of goalies) {
    p.ratings.goaltending = 97;
    p.potential = 97;
    p.birth = `${+l.date.slice(0, 4) - 24}-01-01`;
    p.contract.years = 6;
  }
  assert.equal(at("G").level, "Deep");
  assert.equal(at("G").place, 1);
  for (const p of goalies) p.birth = `${+l.date.slice(0, 4) - 36}-01-01`;
  assert.notEqual(at("G").place, 1);
  assert.match(at("G").why.join(), /2 of the first 2 are 31 or older/);
  for (const p of goalies) p.birth = `${+l.date.slice(0, 4) - 28}-01-01`;
  const signed = at("G").place;
  for (const p of goalies) p.contract.years = 1;
  assert.ok(at("G").place >= signed);
  assert.match(at("G").why.join(), /2 can leave this summer/);
  const other = l.clubs.find((c) => c.id !== l.user).id;
  for (const p of Object.values(l.players))
    if (p.position === "G" && p.clubId === l.user) p.clubId = other;
  assert.equal(at("G").level, "Thin");
  assert.match(at("G").why.join(), /Only 0 on the roster/);
  assert.ok(x.thinAt(x.needsOf(l, l.user)).has("G"));
});

test("reading boards and needs changes nothing", async () => {
  const x = await load(),
    l = league(x);
  opine(l, x.scoutsOf(l)[0], x.prospects(l)[0], 80);
  const before = JSON.stringify(l);
  x.scoutBoards(l);
  x.needs(l);
  assert.equal(JSON.stringify(l), before);
});
