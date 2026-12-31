const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
let x, base;
test.before(async () => {
  x = Object.assign(
    {},
    ...(await Promise.all(
      ["market", "create", "core", "storage", "transactions"].map((n) => import(root + n + ".mts")),
    )),
  );
  base = x.createLeague({ ...x.defaultConfig(), seed: 198 });
  base.phase = "Draft";
  base.date = x.seasonDates(base.season).draft;
  base.draft = { order: base.clubs.map((c) => c.id), made: [] };
});
const slot = (l, n) =>
  l.picks.find(
    (k) =>
      k.original === l.draft.order[(n - 1) % 32] &&
      k.round === Math.ceil(n / 32) &&
      k.year === l.season + 1,
  );
function trade(l, offer, want) {
  const clubs = [l.user, l.clubs.find((c) => c.id !== l.user).id];
  const picks = [offer, want].map((a, i) =>
    a.map((n) => {
      const k = slot(l, n);
      k.owner = clubs[i];
      return k.id;
    }),
  );
  return { clubs, picks, players: [[], []], date: l.date, id: "deal" };
}
test("market anchors and all 223 neighbouring picks decline, including round boundaries", () => {
  const prices = Array.from(
    { length: 224 },
    (_, i) => (x.pickValue(base, slot(base, i + 1), null) * 100) / 45,
  );
  for (const [n, anchor] of [
    [1, 100],
    [2, 72.69],
    [14, 26.46],
  ])
    assert.ok(Math.abs(prices[n - 1] - anchor) < 1e-6);
  for (let i = 1; i < prices.length; i++) assert.ok(prices[i] < prices[i - 1], String(i + 1));
});
test("completed trade-up shapes, spam controls and human/CPU symmetry", () => {
  for (const [target, offer, ok] of [
    [11, [27, 34, 45], true],
    [11, [14, 42], true],
    [27, [34, 50], true],
    [2, [16, 65], false],
    [32, [65, 66, 67], false],
    [5, Array.from({ length: 9 }, (_, i) => 33 + i), false],
    [2, [3, 16, 33], true],
  ]) {
    const l = structuredClone(base),
      d = trade(l, offer, [target]);
    for (const plan of ["Building", "Rebuilding", "Contending"]) {
      x.clubOf(l, d.clubs[1]).plan = plan;
      const judge = (user) => {
        l.user = user;
        const { ok, get, give, need, problems } = x.judge(l, d);
        assert.deepEqual(problems, []);
        return { ok, get, give, need };
      };
      const v = judge(d.clubs[0]);
      assert.deepEqual(judge(l.clubs[28].id), v);
      assert.equal(v.ok, ok, offer + " for " + target + " " + plan);
      if (ok)
        assert.equal(x.trade(l, d).picks.find((k) => k.id === d.picks[1][0]).owner, d.clubs[0]);
    }
  }
});
test("neutral display and internal valuation grow past first overall, without exposing potential", () => {
  const l = structuredClone(base),
    p = x.roster(l, l.user).find((p) => p.position === "C");
  p.birth = "1999-01-15";
  p.contract = { salary: 8000000, years: 3 };
  delete p.injury;
  const pairs = [84, 91, 96, 99].map((r) => {
    for (const a in p.ratings) p.ratings[a] = r;
    return [x.marketIndex(l, p), x.playerValue(l, p, null)];
  });
  for (let i = 1; i < pairs.length; i++)
    for (const j of [0, 1]) assert.ok(pairs[i][j] > pairs[i - 1][j]);
  assert.ok(pairs[2][0] > 100);
  p.birth = "2006-01-15";
  Object.defineProperty(p, "potential", {
    get() {
      throw Error("private potential");
    },
  });
  assert.ok(x.marketIndex(l, p) > 100);
});
test("a listed destination or full no-trade clause overrides any price", () => {
  for (const kind of ["M-NTC", "NTC"]) {
    const l = structuredClone(base),
      d = trade(l, [1, 2, 3], []),
      p = x.roster(l, d.clubs[1]).find((p) => p.position === "C");
    d.players[1] = [p.id];
    p.contract.clause = { kind, ...(kind === "M-NTC" ? { clubs: [d.clubs[0]] } : {}) };
    const v = x.judge(l, d);
    assert.ok(!v.ok);
    assert.match(v.problems.join(" "), /clause|block|consent|trade list|waive/i);
  }
});
test("retaining an expiring salary costs less at the deadline, full cap transfer unchanged", () => {
  const l = structuredClone(base),
    d = trade(l, [15], []),
    p = x.roster(l, d.clubs[1]).find((p) => p.position === "C");
  p.contract = { salary: 4000000, years: 1 };
  p.birth = "1995-01-05";
  delete l.draft;
  l.phase = "Regular season";
  d.players[1] = [p.id];
  const delta = (date) => {
    d.date = l.date = date;
    const plain = x.judge(l, d),
      half = x.judge(l, { ...d, retain: { [p.id]: 0.5 } });
    assert.equal(plain.caps[0].after.used - half.caps[0].after.used, 2000000);
    return half.give - plain.give;
  };
  const { open, deadline } = x.seasonDates(l.season);
  const a = delta(open),
    b = delta(deadline);
  assert.ok(b > 0 && b < a, [a, b].join());
});

test("2025 held-out swap shapes price both outgoing sides and discount a future fifth", () => {
  for (const future of [false, true]) {
    const l = structuredClone(base),
      d = future ? trade(l, [34, 62], [29]) : trade(l, [38, 57], [36, 68]);
    if (future) {
      const fifth = l.picks.find(
        (k) => k.year === l.season + 3 && k.round === 5 && k.owner === d.clubs[0],
      );
      d.picks[0].push(fifth.id);
    }
    // Hold the shipped close-offer threshold fixed. A completed deal may still be a near miss.
    for (const plan of ["Building", "Rebuilding", "Contending"]) {
      x.clubOf(l, d.clubs[1]).plan = plan;
      const v = x.judge(l, d);
      assert.deepEqual(v.problems, []);
      assert.ok(v.ok || (!future && v.need - v.get < v.need * 0.12), v.text);
      l.user = l.clubs[28].id;
      const cpu = x.judge(l, d);
      assert.deepEqual([cpu.ok, cpu.get, cpu.need], [v.ok, v.get, v.need]);
      l.user = d.clubs[0];
    }
  }
});
test("full-looking firsts cannot automatically buy a franchise centre and adding a liability does not help", () => {
  const l = structuredClone(base),
    d = trade(l, [1, 2, 3], []);
  const p = x.roster(l, d.clubs[1]).find((p) => p.position === "C");
  p.birth = "1999-01-15";
  p.contract = { salary: 8000000, years: 4 };
  p.potential = 99;
  for (const k in p.ratings) p.ratings[k] = 99;
  d.players[1] = [p.id];
  l.config.roster = 26;
  const v = x.judge(l, d);
  assert.deepEqual(v.problems, []);
  assert.ok(!v.ok);
  assert.ok(v.give > 45);
  const dump = x.roster(l, l.user, "minors").find((p) => p.position !== "G");
  dump.contract = { salary: 5000000, years: 3 };
  dump.birth = "1990-04-03";
  for (const k in dump.ratings) dump.ratings[k] = 65;
  assert.ok(x.marketIndex(l, dump) < 0);
  d.players[0] = [dump.id];
  const extra = x.judge(l, d);
  assert.deepEqual(extra.problems, []);
  assert.ok(extra.need - extra.get > v.need - v.get);
});
