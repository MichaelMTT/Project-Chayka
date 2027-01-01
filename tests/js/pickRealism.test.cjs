const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
let base, x;
test.before(async () => {
  x = Object.assign(
    {},
    ...(await Promise.all(["create", "market"].map((name) => import(root + name + ".mts")))),
  );
  base = x.createLeague({ ...x.defaultConfig(), seed: 198 });
  base.phase = "Draft";
  base.date = x.seasonDates(base.season).draft;
  base.draft = { order: base.clubs.map((c) => c.id), made: [] };
});

// The original club determines the known slot even if another club owns it.
// Reassign existing assets instead of inventing picks or reusing an ID.
function fixture(sent, requested) {
  const l = structuredClone(base);
  const order = l.draft.order;
  assert.equal(order.length, 32);
  const clubs = [order[15], order[1]];
  l.user = clubs[0];
  const picks = [sent, requested].map((slots, side) =>
    slots.map((slot) => {
      const original = order[(slot - 1) % order.length];
      const round = Math.ceil(slot / order.length);
      const pick = l.picks.find(
        (k) => k.year === l.season + 1 && k.original === original && k.round === round,
      );
      pick.owner = clubs[side];
      return pick.id;
    }),
  );
  const d = { id: "swap", date: l.date, clubs, players: [[], []], picks };
  return { l, d };
}

const bundle = (start, count) => Array.from({ length: count }, (_, i) => start + i);
for (const [name, sent, requested, accepted] of [
  ["No. 16 and even the earliest third cannot buy No. 2", [16, 65], [2], false],
  ["ten early thirds cannot buy No. 16", bundle(65, 10), [16], false],
  ["ten early fourths cannot buy No. 24", bundle(97, 10), [24], false],
  ["sixteen fifths cannot buy No. 32", bundle(129, 16), [32], false],
  ["a nearby first, second and seventh can buy No. 21", [26, 57, 198], [21], true],
  ["moving up preserves early access even with a late throw-in", [1], [2, 200], true],
  ["a premium offer can still buy No. 2", [3, 5, 10], [2], true],
  ["a nearby first and second can move up three spots", [24, 57], [21], true],
  ["a two-sided first and second round swap remains possible", [20, 54, 61], [18, 50], true],
]) {
  test("known picks: " + name, () => {
    const { l, d } = fixture(sent, requested);
    const rng = l.rng;
    for (const user of [d.clubs[0], l.draft.order[29]]) {
      l.user = user;
      const v = x.judge(l, d);
      assert.deepEqual(v.problems, [], "all assets must be legal before testing valuation");
      assert.equal(v.ok, accepted, user + " as user: " + v.text);
      assert.equal(l.rng, rng);
    }
  });
}

test("pick trades transfer each asset once and fail when either side loses ownership", () => {
  const { l, d } = fixture([24, 57], [21]);
  const traded = x.trade(l, d);
  assert.equal(traded.picks.length, l.picks.length);
  for (const side of [0, 1]) {
    for (const id of d.picks[side]) {
      assert.equal(traded.picks.find((k) => k.id === id).owner, d.clubs[1 - side]);
    }
    const pick = l.picks.find((k) => k.id === d.picks[side][0]);
    pick.owner = l.draft.order[29];
    assert.ok(x.judge(l, d).problems.length);
    assert.throws(() => x.trade(l, d));
    pick.owner = d.clubs[side];
  }
});

test("reordering a bundle does not change its price or the decision", () => {
  const { l, d } = fixture([16, 65, 100, 112, 160], [2]);
  const first = x.judge(l, d);
  d.picks[0].reverse();
  const next = x.judge(l, d);
  assert.equal(next.get, first.get);
  assert.equal(next.ok, first.ok);
});
for (const [sent, target, ok] of [
  [[1], 2, true],
  [[3, 16, 33], 2, true],
  [bundle(65, 3), 32, false],
  [bundle(33, 9), 5, false],
  [bundle(65, 7), 14, false],
  [bundle(97, 6), 26, false],
  [bundle(129, 14), 32, false],
])
  test("legal lead pick " + sent[0] + " and " + (sent.length - 1) + " extras for " + target, () => {
    const { l, d } = fixture(sent, [target]);
    for (const user of [d.clubs[0], l.draft.order[31]]) {
      l.user = user;
      const v = x.judge(l, d);
      assert.deepEqual(v.problems, []);
      assert.equal(v.ok, ok, v.text);
      if (!ok) assert.throws(() => x.trade(l, d));
    }
  });

function setClass(l, stars = 0) {
  const pool = Object.values(l.players).filter((p) => p.status === "pool");
  for (const [i, p] of pool.entries()) {
    p.position = "LD";
    p.potential = i < stars ? 97 : 60;
    for (const s in p.ratings) p.ratings[s] = i < stars ? 95 : 50;
  }
  return pool;
}
test("Only the owner’s dated observations, position shortage and remaining choices inform a tier", () => {
  const { l, d } = fixture([16, 65], [2]);
  const ask = () => x.judge(l, d).give;
  const pool = setClass(l);
  const neutral = ask();
  setClass(l, 2);
  assert.equal(ask(), neutral);
  const owner = d.clubs[1];
  const players = Object.fromEntries(
    pool.map((p) => [p.id, [l.date, l.date, 50, 60, 0, 2, 75, 40]]),
  );
  l.draftVisits = { year: l.season + 1, date: l.date, clubs: { [owner]: { cursor: 0, players } } };
  const flat = ask();
  setClass(l, 0);
  assert.equal(ask(), flat);
  for (const p of pool.slice(0, 2)) players[p.id] = [l.date, l.date, 95, 97, 0, 2, 75, 40];
  const steep = ask();
  assert.ok(steep > flat);
  l.scouting.list = [pool[1].id];
  l.scouting.knowledge[pool[1].id] = 99;
  l.scouting.views = { [pool[1].id]: { private: [l.date, l.date, 30, 31, 0, 3, 95, 99] } };
  assert.equal(ask(), steep);
  delete players[pool.at(-1).id];
  assert.equal(ask(), neutral);
  players[pool.at(-1).id] = [l.date, l.date, 50, 60, 0, 2, 75, 40];
  l.rng++;
  assert.equal(ask(), steep);
  for (const p of Object.values(l.players))
    if (p.clubId === d.clubs[1] && p.position !== "G") p.position = "LD";
  const deep = ask();
  for (const p of Object.values(l.players))
    if (p.clubId === d.clubs[1] && p.position !== "G") p.position = "LW";
  const thin = ask();
  assert.ok(thin > deep);
  l.draft.made.push({ clubId: d.clubs[1], playerId: pool[0].id });
  assert.ok(ask() < thin);
});
test("rebuilding and keeping the last available first increase the ask", () => {
  const { l, d } = fixture([16, 65], [2]);
  const ask = () => x.judge(l, d).give;
  const seller = l.clubs.find((c) => c.id === d.clubs[1]);
  seller.plan = "Contending";
  const contend = ask();
  seller.plan = "Rebuilding";
  const rebuild = ask();
  assert.ok(rebuild > contend);
  l.picks.find(
    (k) => k.year === l.season + 1 && k.round === 1 && k.original === l.draft.order[10],
  ).owner = seller.id;
  assert.ok(ask() < rebuild);
});
test("before the draw, a protected bottom pick prices its fallback without borrowing current class talent", async () => {
  const { standings } = await import(root + "records.mts");
  const { l, d } = fixture([16], [2]);
  l.phase = "Regular season";
  l.date = d.date = x.seasonDates(l.season).deadline;
  l.draft = null;
  for (const g of l.schedule) g.result = { score: [3, 1], finish: "REG" };
  const order = standings(l)
    .reverse()
    .map((r) => r.clubId);
  const first = (original, wait = 0) =>
    l.picks.find((k) => k.year === l.season + 1 + wait && k.round === 1 && k.original === original);
  const k = first(order[0]),
    later = first(order[0], 1),
    late = first(order.at(-1));
  d.clubs = [late.owner, k.owner];
  l.user = late.owner;
  d.picks = [[late.id], [k.id]];
  const ask = () => {
    const v = x.judge(l, d);
    assert.deepEqual(v.problems, []);
    return v.give;
  };
  const open = ask();
  l.rng++;
  assert.equal(ask(), open);
  d.terms = { [k.id]: { kind: "lottery", subject: k.original, target: 10 } };
  const protectedCost = ask();
  assert.ok(protectedCost < open);
  setClass(l, 5);
  assert.ok(Math.abs(ask() - protectedCost) < 1e-8);
  delete d.terms;
  d.picks[1] = [later.id];
  assert.ok(Math.abs(ask() - protectedCost) < 1e-8);
});
test("missing and duplicate picks are illegal", () => {
  const { l, d } = fixture([16], [2]);
  d.picks[0].push(d.picks[0][0]);
  assert.ok(x.judge(l, d).problems.length);
  l.picks = l.picks.filter((k) => k.id !== d.picks[1][0]);
  d.picks[0].pop();
  assert.ok(x.judge(l, d).problems.length);
});

test("strong player leads restore value to supporting picks, with diminishing returns", async () => {
  const { pickCredits } = await import(root + "pickMarket.mts");
  const credit = (player) => pickCredits([3, 3, 3, 3, 3], 10, player);
  const weak = credit(0),
    strong = credit(9);
  assert.equal(weak[0], strong[0]);
  assert.ok(weak[1] < strong[1]);
  assert.ok(strong[4] > 0 && strong[4] < strong[3] && strong[3] < strong[2]);
});
test("an already used first does not count as a second chance to select", () => {
  const { l, d } = fixture([16], [2]);
  const ask = () => x.judge(l, d).give;
  const before = ask();
  const k = l.picks.find(
    (p) => p.round === 1 && p.original === l.draft.order[0] && p.year === l.season + 1,
  );
  k.owner = d.clubs[1];
  assert.ok(ask() < before);
  const p = Object.values(l.players).find((p) => p.status === "pool");
  l.draft.made.push({ pickId: k.id, clubId: k.owner, playerId: p.id });
  const used = ask();
  k.owner = d.clubs[0];
  assert.equal(ask(), used);
  d.picks[0].push(k.id);
  assert.match(x.judge(l, d).problems.join(" "), /already been used/);
});
test("public tier gaps and shortages influence early and middle firsts", async () => {
  const { firstRoundCost } = await import(root + "pickMarket.mts");
  for (const slot of [9, 11, 15, 19]) {
    const { l, d } = fixture([slot + 3, 42], [slot]);
    const k = l.picks.find((p) => p.id === d.picks[1][0]);
    const ask = (gap, need) =>
      firstRoundCost(l, d, new Set(), () => ({
        board: Array.from({ length: 32 }, (_, i) => ({
          spot: "D",
          grade: i < slot ? 80 : 80 - gap,
        })),
        priority: () => (need ? 0.25 : 0),
      }))(k, slot - 1);
    assert.ok(ask(0, false) < 1);
    assert.ok(ask(0, true) > ask(0, false));
    assert.ok(ask(3, false) > ask(1, false) && ask(1, false) > ask(0, false));
  }
});
test("A trade down remains possible without observations, but neither side can move up for free", () => {
  const answers = [];
  for (const seed of [4, 161, 198]) {
    const { l, d } = fixture([14, 42], [11]);
    const generated = x.createLeague({ ...x.defaultConfig(), seed });
    generated.phase = l.phase;
    generated.date = l.date;
    generated.draft = l.draft;
    generated.picks = l.picks;
    const results = [d.clubs[0], l.draft.order[31]].map((user) => {
      generated.user = user;
      const v = x.judge(generated, d);
      assert.deepEqual(v.problems, []);
      return v.ok;
    });
    assert.equal(results[0], results[1]);
    answers.push(results[0]);
  }
  assert.ok(answers.includes(true));
  for (const slot of [11, 16, 21, 24]) {
    const { l, d } = fixture([slot + 1], [slot]);
    for (const user of [d.clubs[0], l.draft.order[31]]) {
      l.user = user;
      const v = x.judge(l, d);
      assert.deepEqual(v.problems, []);
      assert.equal(v.ok, false);
    }
  }
});
