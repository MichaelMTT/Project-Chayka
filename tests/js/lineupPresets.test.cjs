const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "core",
        "affiliate",
        "storage",
        "lines",
        "lineupPresets",
        "iceTime",
        "promises",
        "records",
        "postseason",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
  );
const make = (x, full = false) =>
  x.createLeague({
    ...x.defaultConfig(),
    seed: 1,
    clubs: full ? 32 : 8,
    playoffClubs: full ? 16 : 4,
    games: full ? 82 : 28,
    nhlRules: full,
  });
const club = (x, l) => x.clubOf(l, l.user);
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
function verify(x, l, v) {
  const c = club(x, l),
    sheet = x.sheetFor(l, c);
  assert.deepEqual(sheet.lines, v.lines);
  assert.equal(new Set(sheet.players.map((p) => p.id)).size, 20);
  assert.deepEqual(x.lineProblems(l, l.user, v.lines), []);
  assert.equal(x.iceProblem(c.iceTime), null);
  for (const row of x.iceRows(l, c, sheet.lines))
    assert.equal(row.target, v.changes.find((r) => r.playerId === row.p.id).after);
  assert.deepEqual(
    v.displaced,
    v.changes.filter((r) => r.to === "Scratch").map((r) => r.playerId),
  );
}
test("#203 four explicit strategies change real deployments and preserve hand-picked goalie order", async () => {
  const x = await load(),
    n = make(x),
    base = x.bestLines(n, club(x, n));
  base.goalies.reverse();
  const l = x.setLines(n, base),
    before = structuredClone(l);
  const proposals = x.lineupPresets.map((name) => x.previewPreset(l, name));
  assert.deepEqual(l, before);
  const [win, young, stack, spread] = proposals;
  assert.equal(new Set(proposals.map((v) => JSON.stringify(v.iceTime))).size, 4);
  assert.ok(stack.iceTime.forwards[0] > win.iceTime.forwards[0]);
  assert.ok(spread.iceTime.forwards[3] > young.iceTime.forwards[3]);
  assert.notDeepEqual(spread.lines.forwards, win.lines.forwards);
  assert.notDeepEqual(stack.lines.forwards, win.lines.forwards);
  assert.ok(young.displaced.length > 0);
  const minutes = (v) =>
    v.changes.reduce((sum, r) => sum + (x.ageOf(l, l.players[r.playerId]) <= 23 ? r.after : 0), 0);
  assert.ok(minutes(young) > minutes(win));
  for (const v of proposals) {
    assert.ok(v.manual);
    assert.deepEqual(v.lines.goalies, base.goalies);
    assert.deepEqual(v, x.previewPreset(l, v.preset));
    const applied = x.applyPreset(l, v);
    verify(x, reopen(x, applied), v);
    assert.equal(l.rng, applied.rng);
    assert.deepEqual(l.players, applied.players);
  }
  assert.deepEqual(l, before);
});
test("#203 lock and promise conflicts are visible, stale choices refused and temporary cover returns", async () => {
  const x = await load(),
    l = x.setLines(make(x), null),
    base = x.bestLines(l, club(x, l));
  const id = base.forwards[0][1],
    spot = { unit: "forwards", row: 3, slot: 1 };
  const n = x.setLineLock(l, spot, id);
  x.makePromise(n, n.players[id], "line");
  for (const name of x.lineupPresets) {
    const healthy = x.previewPreset(n, name);
    assert.equal(healthy.lines.forwards[3][1], id);
    assert.ok(healthy.promiseRisks.includes(id));
    const changed = x.setLines(n, structuredClone(x.repairLines(n, club(x, n)).lines));
    assert.throws(() => x.applyPreset(changed, healthy), /Review/);
    const hurt = structuredClone(n);
    hurt.players[id].injury = { description: "Knee", until: x.addDays(n.date, 10) };
    assert.throws(() => x.applyPreset(hurt, healthy), /Review/);
    const v = x.previewPreset(hurt, name);
    assert.equal(v.locks[0].reason, "Injured");
    const r = reopen(x, x.applyPreset(hurt, v));
    verify(x, r, v);
    assert.equal(club(x, r).lineLocks[0].playerId, id);
    r.players[id].injury = null;
    assert.equal(x.sheetFor(r, club(x, r)).lines.forwards[3][1], id);
  }
  const stale = x.previewPreset(n, "Win Now");
  stale.iceTime.powerPlay = 75;
  assert.throws(() => x.applyPreset(n, stale), /Review/);
  for (const p of x.roster(n, n.user).filter((p) => p.position === "G"))
    p.injury = { description: "Hip", until: x.addDays(n.date, 7) };
  for (const name of x.lineupPresets) assert.equal(x.previewPreset(n, name), null);
});
test("#203 affiliate applies separately without changing the NHL bench or promoting tryouts", async () => {
  const x = await load(),
    l = make(x),
    v = x.viewOf(l);
  const normal = x.previewPreset(v, "Win Now");
  const youthMinutes = (review) =>
    review.changes
      .filter((r) => !x.isTryout(r.playerId) && x.ageOf(v, v.players[r.playerId]) <= 23)
      .reduce((sum, r) => sum + r.after, 0);
  assert.ok(youthMinutes(x.previewPreset(v, "Develop Prospects")) > youthMinutes(normal));
  for (const name of x.lineupPresets) {
    const review = x.previewPreset(v, name);
    assert.throws(() => x.applyPreset(l, review), /Review/);
    const n = reopen(
      x,
      x.throughAffiliate(l, (a) => x.applyPreset(a, review)),
    );
    verify(x, x.viewOf(n), review);
    assert.deepEqual(JSON.parse(JSON.stringify(club(x, l))), club(x, n));
    if (name === "Spread Out Lines")
      for (const [i, line] of normal.lines.forwards.entries())
        line.forEach((id, k) => {
          if (x.isTryout(id)) assert.equal(review.lines.forwards[i][k], id);
        });
  }
});
function season(x, wins, played = 24, full = false) {
  const l = make(x, full);
  l.phase = "Regular season";
  let count = 0;
  for (const g of l.schedule) {
    if ([g.home, g.away].includes(l.user) && ++count > played) break;
    const lose = (g.home === l.user && count > wins) || (g.away === l.user && count <= wins);
    g.result = { score: lose ? [0, 1] : [1, 0], finish: "REG" };
  }
  return l;
}
test("#203 a late-season suggestion uses the actual cutoff and never applies itself", async () => {
  const x = await load();
  for (const l of [season(x, 24), season(x, 0, 12), season(x, 11), season(x, 0, 28)])
    assert.equal(x.prospectRecommendation(l), null);
  const danger = season(x, 9),
    thin = x.prospectRecommendation(danger);
  assert.equal(thin.status, "In danger");
  assert.equal(thin.cutoff, thin.points + thin.possible);
  const l = season(x, 0);
  club(x, l).plan = "Rebuilding";
  const previous = structuredClone(l),
    r = x.prospectRecommendation(l);
  assert.equal(r.status, "Eliminated");
  assert.ok(r.gains.length && r.gains.every((g) => g.after - g.before >= 2));
  assert.deepEqual(l, previous);
  const declined = reopen(x, x.declineProspectRecommendation(l, r));
  assert.deepEqual(club(x, declined).lines, club(x, l).lines);
  assert.equal(x.prospectRecommendation(declined), null);
  assert.equal(x.prospectRecommendation(reopen(x, x.applyPreset(l, r.preview))), null);
  assert.throws(() => x.declineProspectRecommendation(declined, r), /Review/);
  assert.equal(x.prospectRecommendation(x.viewOf(l)), null);
  const next = structuredClone(declined);
  next.season++;
  assert.ok(x.prospectRecommendation(reopen(x, next)));
  club(x, declined).prospectReviewSeason = l.season + 1;
  assert.throws(() => reopen(x, declined), /review season/);
  for (const p of x.roster(l, l.user)) p.birth = "1995-01-01";
  assert.equal(x.prospectRecommendation(l), null);
});
test("#203 division and wild-card field agrees with the playoff bracket at the optimistic cutoff", async () => {
  const x = await load(),
    l = season(x, 0, 76, true),
    r = x.prospectRecommendation(l);
  assert.equal(r.status, "Eliminated");
  const others = x.conferenceOf(l, club(x, l).conference).filter((c) => c.clubId !== l.user);
  function inside(points) {
    const order = [
      ...others.filter((t) => t.pts > points).map((t) => t.clubId),
      l.user,
      ...others.filter((t) => t.pts <= points).map((t) => t.clubId),
    ];
    return x.divisionPairs(l, order).flat().includes(l.user);
  }
  assert.ok(inside(r.cutoff));
  assert.ok(!inside(r.cutoff - 1));
});
