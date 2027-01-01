const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
async function setup(boost = true) {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "storage",
        "market",
        "projections",
        "scouting",
        "mocks",
        "proScouting",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 149,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
  });
  const p = l.players.p82;
  if (boost) for (const s of l.staff) if (s.role === "Scout" && s.clubId === l.user) s.rating = 90;
  l.stats[p.id] = {
    season: l.season,
    playoffs: false,
    gp: 12,
    toi: 12 * 900,
    pkToi: 12 * 80,
    g: 2,
    a: 4,
    sa: 320,
    ga: 26,
    clubId: p.clubId,
  };
  return { x, l, p };
}
test("dated pro views age, refresh, and reload without advancing RNG or consulting a later hidden ceiling", async () => {
  const { x, l, p } = await setup();
  const before = JSON.stringify(l);
  const seen = x.reviewPro(l, p.id);
  assert.equal(before, JSON.stringify(l));
  assert.equal(seen.rng, l.rng);
  assert.equal(x.proReport(l, p.id), null);
  const fresh = x.proReport(seen, p.id);
  assert.equal(fresh.watched, l.date);
  assert.equal(fresh.stale, false);
  assert.equal(fresh.looks, 1);
  assert.equal(x.reviewPro(seen, p.id), seen);
  assert.deepEqual(x.proReport(x.checkLeague(JSON.parse(JSON.stringify(seen))), p.id), fresh);
  const old = structuredClone(seen);
  old.date = x.addDays(l.date, 180);
  const stale = x.proReport(old, p.id);
  assert.equal(stale.stale, true);
  assert.equal(stale.confidence, "Low");
  assert.equal(stale.estimate, null);
  assert.notEqual(stale.advice, fresh.advice);
  assert.ok(stale.range[1] - stale.range[0] > fresh.range[1] - fresh.range[0]);
  old.stats[p.id].gp = 40;
  assert.equal(stale.canReview, false);
  const beforeHidden = x.proReport(old, p.id);
  assert.equal(beforeHidden.canReview, true);
  assert.deepEqual({ ...beforeHidden, canReview: false, newGames: false }, stale);
  const refreshed = x.proReport(x.reviewPro(old, p.id), p.id);
  assert.equal(refreshed.looks, 2);
  assert.equal(refreshed.confidence, "High");
  assert.notEqual(refreshed.advice, stale.advice);
  Object.defineProperty(old.players[p.id], "potential", {
    get() {
      throw Error("live potential read");
    },
  });
  assert.deepEqual(x.proReport(old, p.id), beforeHidden);
});
test("identical published projections give identical advice, separate from club valuation and legal verdicts", async () => {
  const { x, l } = await setup(false);
  const p = l.players.p144;
  l.stats[p.id] = { ...l.stats.p82, clubId: p.clubId, gp: 28, toi: 28 * 900 };

  const view = (potential) => {
    p.potential = potential;
    const shown = x.projections(l)(p).range;
    const price = x.playerValue(l, p, p.clubId);
    const report = x.proReport(x.reviewPro(l, p.id), p.id);
    return { shown, price, report };
  };
  const a = view(78),
    b = view(79);
  assert.deepEqual(a.shown, b.shown);
  assert.notEqual(a.price, b.price);
  assert.deepEqual(a.report, b.report);
  assert.equal("potential" in a.report, false);
  assert.ok(a.report.estimate, "the cost comparison must not be vacuous");
  const target = l.players.p82;
  const deal = {
    id: "draft",
    date: l.date,
    clubs: [l.user, target.clubId],
    players: [["p21"], [target.id]],
    picks: [["2027-3-nor"], []],
  };
  const club = x.clubOf(l, target.clubId);
  for (const plan of ["Contending", "Rebuilding"]) {
    club.plan = plan;
    const verdict = x.judge(l, deal);
    assert.deepEqual(verdict.problems, []);
    assert.equal(verdict.ok, plan === "Contending");
    assert.deepEqual(x.judge(x.reviewPro(l, target.id), deal), verdict);
  }
});
test("right-shot penalty killers strictly under $4M require observed NHL PK time and matching control", async () => {
  const { x, l, p } = await setup();
  p.shoots = "R";
  p.contract.salary = 3999999;
  p.contract.years = 2;
  delete p.contract.retained;
  const filters = { role: "PK", shot: "R", maxHit: 4000000, minMinutes: 15, minYears: 2 };
  const ids = () => x.proTargets(l, filters).map((r) => r.id);
  assert.deepEqual(ids(), [p.id]);
  p.contract.salary = 4000000;
  assert.deepEqual(ids(), []);
  p.contract.salary = 3999999;
  for (const delta of [
    { gp: 9 },
    { pkToi: 0 },
    { pkToi: undefined },
    { toi: 8000 },
    { playoffs: true },
    { season: l.season - 1 },
  ]) {
    const saved = l.stats[p.id];
    l.stats[p.id] = { ...saved, ...delta };
    assert.deepEqual(ids(), []);
    l.stats[p.id] = saved;
  }
  p.shoots = "L";
  assert.deepEqual(ids(), []);
  p.shoots = "R";
  p.contract.years = 1;
  delete p.contract.next;
  assert.deepEqual(ids(), []);
  assert.deepEqual(x.proTargets({ ...l, level: "AHL" }, {}), []);
});
test("pro reports cannot enable draft mocks or rewrite a legacy draft class", async () => {
  const { x, l, p } = await setup();
  l.date = x.mockDays(l.season).Midseason;
  const n = x.reviewPro(l, p.id);
  assert.deepEqual(n.scouting.knowledge, {});
  x.writeMocks(n);
  assert.deepEqual(
    n.scouting.mocks.map((m) => m.by),
    ["Media"],
  );
  const before = structuredClone(l);
  before.scouting.knowledge = { [x.prospects(l)[0].id]: 20 };
  delete before.scouting.views;
  assert.throws(() => x.reviewPro(before, p.id), /draft class/);
  assert.ok(x.legacyClass(before));
  assert.throws(() => x.reviewPro(l, x.prospects(l)[0].id), /eligible/);
  assert.throws(() => x.reviewPro(l, x.roster(l, l.user)[0].id), /eligible/);
  l.staff = l.staff.filter((s) => s.role !== "Scout" || s.clubId !== l.user);
  assert.throws(() => x.reviewPro(l, p.id), /scout/i);
  const bad = structuredClone(n);
  Object.values(bad.scouting.views[p.id])[0][0] = x.addDays(n.date, 1);
  assert.throws(() => x.checkLeague(bad), /scouting report/);
});
test("no extra looks without new games and low samples never set an asking band", async () => {
  const { x, l, p } = await setup();
  delete l.stats[p.id];
  const seen = x.reviewPro(l, p.id);
  assert.equal(x.proReport(seen, p.id).estimate, null);
  assert.equal(x.proReport(seen, p.id).range, null);
  seen.date = x.addDays(l.date, 90);
  assert.equal(x.reviewPro(seen, p.id), seen);
  assert.equal(x.proReport(seen, p.id).canReview, false);
  seen.stats[p.id] = {
    season: l.season,
    playoffs: false,
    gp: 9,
    toi: 5000,
    pkToi: 600,
    g: 2,
    a: 3,
    sa: 260,
    ga: 25,
    clubId: p.clubId,
  };
  const short = x.reviewPro(seen, p.id);
  assert.equal(x.proReport(short, p.id).confidence, "Low");
  assert.equal(x.proReport(short, p.id).games, 9);
  assert.equal(x.proReport(short, p.id).range, null);
  assert.equal(x.proReport(short, p.id).estimate, null);
  short.date = x.addDays(short.date, 45);
  short.stats[p.id].gp = 26;
  const next = x.proReport(x.reviewPro(short, p.id), p.id);
  assert.equal(next.games, 26);
  assert.ok(next.range);
  assert.notEqual(next.estimate, null);
});
test("the PK role and comparable players use visible evidence only, and a second club cannot read the first book", async () => {
  const { x, l, p } = await setup();
  const row = x.proTargets(l).find((r) => r.id === p.id);
  const other = { ...row, id: "second", cost: row.cost + 10000 };
  assert.deepEqual(x.alternatives([row, other, { ...other, id: "missing", killer: false }], row), [
    other,
  ]);
  assert.ok(x.roleContext(l, row));
  const view = x.reviewPro(l, p.id);
  view.user = l.clubs.find((c) => c.id !== l.user && c.id !== p.clubId).id;
  assert.equal(x.proReport(view, p.id), null);
});

test("pro peaks need ten reviewed games and a credible original opinion, including on existing saves", async () => {
  const { x, l, p } = await setup();
  for (const gp of [0, 1, 9, 10, 28]) {
    const q = structuredClone(l);
    q.stats[p.id].gp = gp;
    if (!gp) delete q.stats[p.id];
    const n = x.reviewPro(q, p.id);
    const report = x.proReport(n, p.id);
    assert.equal(report.games, gp);
    assert.equal(report.watched, l.date);
    assert.equal(!!report.range, gp >= 10);
    assert.equal(!!report.estimate, gp >= 10);
    const old = JSON.parse(JSON.stringify(n));
    // A pre-fix career may have a populated peak despite no usable sample.
    if (gp < 10) old.scouting.views[p.id]["pro:public:" + q.user][3] = 99;
    const loaded = x.checkLeague(old);
    loaded.stats[p.id] = { ...l.stats[p.id], gp: 30 };
    loaded.date = x.addDays(loaded.date, 90);
    const before = JSON.stringify(loaded);
    const dated = x.proReport(loaded, p.id);
    assert.equal(dated.stale, true);
    assert.equal(dated.age, 90);
    assert.equal(dated.games, gp);
    assert.equal(dated.estimate, null);
    assert.equal(!!dated.range, gp >= 10);
    assert.equal(JSON.stringify(loaded), before);
    assert.equal(n.rng, l.rng);
  }
  for (const s of l.staff) if (s.clubId === l.user && s.role === "Scout") s.rating = 40;
  const weak = x.reviewPro(l, p.id);
  assert.equal(x.proReport(weak, p.id).confidence, "Low");
  assert.equal(x.proReport(weak, p.id).range, null);
  for (const s of weak.staff) if (s.clubId === l.user && s.role === "Scout") s.rating = 95;
  weak.date = x.addDays(weak.date, 120);
  assert.equal(x.proReport(weak, p.id).range, null);
});
test("an unobserved pro does not prompt a hidden potential read or change a trade", async () => {
  const { x, l, p } = await setup();
  delete l.stats[p.id];
  const d = {
    id: "check",
    date: l.date,
    clubs: [l.user, p.clubId],
    players: [["p21"], [p.id]],
    picks: [["2027-3-nor"], []],
  };
  assert.deepEqual(x.judge(x.reviewPro(l, p.id), d), x.judge(l, d));
  Object.defineProperty(p, "potential", {
    get() {
      throw Error("unobserved potential read");
    },
  });
  const n = x.reviewPro(l, p.id);
  assert.equal(x.proReport(n, p.id).range, null);
  assert.equal(x.proReport(n, p.id).estimate, null);
});

test("Neither hidden professional skills nor old private projection slots price a report", async () => {
  const { x, l, p } = await setup();
  const review = (grade) => {
    p.potential = grade;
    for (const key of Object.keys(p.ratings)) p.ratings[key] = grade;
    const seen = x.reviewPro(l, p.id);
    const views = seen.scouting.views[p.id];
    const fresh = x.proReport(seen, p.id);
    assert.ok(fresh.range && fresh.estimate);
    const legacy = structuredClone(seen);
    legacy.scouting.views[p.id] = {
      ["pro:" + l.user]: [l.date, l.date, grade, grade, 0, 1, 90, 60],
    };
    const loaded = x.checkLeague(JSON.parse(JSON.stringify(legacy)));
    const old = x.proReport(loaded, p.id);
    assert.equal(old.range, null);
    assert.equal(old.estimate, null);
    assert.equal(old.now, null);
    assert.equal(x.reviewPro(loaded, p.id), loaded);
    return { views, fresh, old };
  };
  assert.deepEqual(review(55), review(96));
  delete l.stats[p.id].g;
  assert.equal(x.proReport(x.reviewPro(l, p.id), p.id).range, null);
});
