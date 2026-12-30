const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "records", "storage", "tradeFit", "market"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
const fixture = (x) => {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 3, clubs: 8, playoffClubs: 4, games: 28 });
  const a = x.clubOf(l, l.user),
    [b, c] = l.clubs.filter((t) => t.id !== a.id);
  for (const t of l.clubs)
    for (const p of x.roster(l, t.id))
      if (p.position !== "G")
        l.stats[p.id] = {
          ...x.blank(l.season, false, t.id),
          gp: 25,
          toi: 18000,
          sog: 30,
          blocks: 10,
        };
  Object.assign(a.tactics, { shooting: "Balanced", coverage: "Zone", offence: "Point shots" });
  const d = x.roster(l, b.id).find((p) => p.position === "RD");
  Object.assign(l.stats[d.id], { sog: 60, blocks: 2 });
  return { l, a, b, c, d };
};
test("#202 identical skater, different receiving system, visible rates and sample confidence", async () => {
  const x = await load(),
    { l, a, b, c, d } = fixture(x),
    fit = () => x.tradeFitsAt(l, a.id)(d);
  const before = structuredClone(l);
  assert.equal(fit().label, "Match");
  assert.equal(fit().confidence, "Moderate");
  assert.equal(fit().signals[0].reason, "Point shots");
  assert.equal(fit().signals[0].playerRate, 12);
  assert.deepEqual(l, before);
  a.tactics.coverage = "Collapse";
  assert.equal(fit().label, "Mixed");
  a.tactics.offence = "Cycle";
  assert.equal(fit().label, "Different profile");
  a.tactics.coverage = "Zone";
  assert.equal(fit().label, "Unknown");
  a.tactics.shooting = "Shoot on sight";
  assert.equal(fit().label, "Match");
  for (const q of x.roster(l, c.id).filter((p) => p.position.endsWith("D")))
    l.stats[q.id].blocks = 30;
  const other = () => x.tradeFitsAt(l, c.id)(d);
  assert.equal(other().label, "Different profile");
  assert.equal(other().confidence, "Low");
  assert.equal(other().signals[0].source, "Observed usage");
  const publicOnly = other();
  c.tactics = { ...a.tactics };
  assert.deepEqual(other(), publicOnly);
  const f = x.roster(l, b.id).find((p) => p.position === "C");
  a.tactics.offence = "Point shots";
  a.tactics.shooting = "Balanced";
  assert.equal(x.tradeFitsAt(l, a.id)(f).label, "Unknown");
});
test("#202 same-role peers, missing observations and old careers cannot turn ratings into evidence", async () => {
  const x = await load(),
    { l, a, d } = fixture(x);
  const fit = () => x.tradeFitsAt(l, a.id)(d);
  const r = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(x.tradeFitsAt(r, a.id)(r.players[d.id]), fit());
  const seen = fit();
  for (const p of Object.values(l.players)) {
    p.birth = "1980-01-01";
    p.potential = 99;
    Object.defineProperty(p, "ratings", {
      get() {
        throw Error("hidden rating read");
      },
    });
  }
  delete l.scouting.views;
  assert.deepEqual(fit(), seen);
  const s = l.stats[d.id];
  for (const change of [
    { gp: 9 },
    { toi: 5999 },
    { sog: null },
    { sog: NaN },
    { season: l.season - 1 },
    { playoffs: true },
  ]) {
    l.stats[d.id] = { ...s, ...change };
    assert.equal(fit().label, "Unknown");
  }
  l.stats[d.id] = { ...s, gp: 12, toi: 9000 };
  assert.equal(fit().confidence, "Low");
  d.status = "rights";
  delete l.stats[d.id];
  assert.equal(fit().label, "Unknown");
  assert.equal(
    x.tradeFitsAt(l, a.id)(x.roster(l, a.id).find((p) => p.position === "G")).label,
    "Unknown",
  );
  l.stats = { [d.id]: s };
  assert.equal(fit().label, "Unknown");
});
test("#202 listed depth counts dual positions once and follows outgoing players and injuries", async () => {
  const x = await load(),
    { l, a, d } = fixture(x);
  const defenders = x.roster(l, a.id).filter((p) => p.position.endsWith("D"));
  defenders.forEach((p, i) => {
    p.position = i < 3 ? "LD" : "RD";
    delete p.alternate;
    if (i >= 6) p.status = "minors";
  });
  const [left, , , , right] = defenders;
  left.alternate = "RD";
  delete d.alternate;
  const need = (out = []) => x.tradeFitsAt(l, a.id, out)(d).need;
  assert.match(need(), /covered/);
  assert.equal(need([right.id]), "Opening at RD");
  assert.match(need([left.id]), /covered/);
  d.alternate = "LD";
  assert.equal(need([left.id]), "Opening at LD");
  right.injury = { description: "Knee", until: x.addDays(l.date, 10) };
  assert.equal(need(), "Opening at RD");
  right.injury = null;
  assert.match(need(), /covered/);
});

test("#202 a trade preview leaves decisions, eligibility, raw attributes and RNG unchanged", async () => {
  const x = await load(),
    { l, a, b, d } = fixture(x);
  const mine = x.roster(l, a.id).find((p) => p.position === "RD");
  const deal = {
    id: "check",
    date: l.date,
    clubs: [a.id, b.id],
    players: [[mine.id], [d.id]],
    picks: [[], []],
  };
  const before = x.judge(l, deal),
    saved = structuredClone(l);
  for (const i of [0, 1]) {
    const evaluate = x.tradeFitsAt(l, deal.clubs[1 - i], deal.players[1 - i]);
    for (const p of x.roster(l, deal.clubs[i])) assert.deepEqual(evaluate(p), evaluate(p));
  }
  assert.deepEqual(l, saved);
  assert.deepEqual(x.judge(l, deal), before);
});
