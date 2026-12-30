const test = require("node:test"),
  assert = require("node:assert/strict");
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "market",
        "restricted",
        "affiliate",
        "lines",
        "storage",
        "office",
        "season",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 26,
  });
  return { x, l };
}
test("a young depth player can be acquired for a premium despite a high ceiling", async () => {
  const { x, l } = await setup();
  const team = l.clubs.find((c) => c.id !== l.user);
  const p = x.roster(l, team.id, "minors").find((p) => x.overall(p) < 80 && p.position !== "G");
  p.birth = "2005-02-01";
  p.potential = 92;
  delete p.contract.clause;
  assert.equal(x.availableForTrade(l, p), false);
  l.config.floor = 0;
  l.config.cap *= 2;
  const picks = l.picks.filter((k) => k.owner === l.user && k.round === 1).map((k) => k.id);
  const d = {
    id: "core",
    date: l.date,
    clubs: [l.user, team.id],
    players: [[], [p.id]],
    picks: [picks, []],
  };
  const verdict = x.judge(l, d);
  assert.ok(verdict.ok, verdict.text);
});
test("affiliate lineup survives reload, reaches the game and replaces a recalled skater", async () => {
  const { x, l } = await setup();
  const v = x.viewOf(l),
    { lines } = x.repairLines(v, x.clubOf(v, l.user));
  lines.forwards.reverse();
  const n = x.checkLeague(
    JSON.parse(JSON.stringify(x.throughAffiliate(l, (a) => x.setLines(a, lines)))),
  );
  const game = n.affiliate.schedule.find((g) => g.home === l.user);
  assert.deepEqual(x.affiliateSetup(n, game).teams[0].lines, lines);
  const id = lines.forwards.flat().find((id) => n.players[id]);
  n.players[id].status = "club";
  assert.ok(!x.affiliateSetup(n, game).teams[0].lines.forwards.flat().includes(id));
  assert.throws(() => x.throughAffiliate(n, (a) => x.setLines(a, lines)), /Send the player down/);
});
test("two-way signing uses the affiliate rate only in the minors and respects contract slots", async () => {
  const { x, l } = await setup();
  const p = Object.values(l.players).find((p) => p.status === "free" && x.twoWayEligible(l, p));
  assert.ok(p);
  l.config.roster = x.payroll(l, l.user).count;
  const offer = { salary: l.config.minimum * 2, years: 1, twoWay: true };
  const n = x.offerContract(l, p.id, offer).league,
    q = n.players[p.id];
  assert.ok(q.contract?.minorSalary);
  assert.equal(q.status === "minors" || x.onWaivers(n, q), true);
  assert.equal(x.payroll(n, n.user).contracts, x.payroll(l, l.user).contracts + 1);
  assert.equal(x.needsWaivers(n, q), x.onWaivers(n, q));
  q.status = "minors";
  n.waivers = [];
  const saved = x.checkLeague(JSON.parse(JSON.stringify(n)));
  const wages = x.forecast(saved).out.players;
  saved.players[p.id].status = "club";
  assert.equal(x.forecast(saved).out.players - wages, offer.salary - q.contract.minorSalary);
  assert.equal(x.hit(q), offer.salary);
});

test("a franchise cornerstone costs more than a superstar but accepts a blockbuster", async () => {
  const { x, l } = await setup();
  const team = l.clubs.find((c) => c.id !== l.user);
  team.plan = "Contending";
  l.config.floor = 0;
  l.config.cap *= 2;
  function elite(id, i) {
    const p = x.roster(l, id).filter((p) => p.position !== "G")[i];
    for (const k of Object.keys(p.ratings)) p.ratings[k] = 96;
    p.potential = 99;
    p.birth = "2000-02-01";
    p.contract = { ...p.contract, salary: 9000000, years: 4 };
    delete p.contract.clause;
    return p.id;
  }
  const target = elite(team.id, 0),
    a = elite(l.user, 0),
    b = elite(l.user, 1);
  const picks = l.picks.filter((k) => k.owner === l.user && k.round === 1).map((k) => k.id);
  const d = {
    id: "core",
    date: l.date,
    clubs: [l.user, team.id],
    players: [[a], [target]],
    picks: [[], []],
  };
  assert.equal(x.availableForTrade(l, l.players[target]), false);
  const low = x.judge(l, d);
  assert.deepEqual(low.problems, []);
  assert.equal(low.ok, false);
  d.players[0] = [a, b];
  d.picks[0] = picks;
  const high = x.judge(l, d);
  assert.ok(high.ok, high.text);
});
test("opening-day buyers leave time for competing offers", async () => {
  const { x, l } = await setup();
  const team = l.clubs.find((c) => c.id !== l.user);
  l.phase = "Free agency";
  l.date = x.seasonDates(l.season).market;
  l.config.roster = 30;
  for (const q of x.roster(l, team.id)) q.contract.salary = l.config.minimum;
  const p = Object.values(l.players).find((p) => p.status === "free" && p.position !== "G");
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 98;
  p.birth = "2000-02-01";
  x.clubsShop(l, 1, team.id);
  assert.equal(p.status, "free");
  assert.ok(l.bids.some((b) => b.playerId === p.id));
});

test("schema 14 preserves both schema 12 save shapes and beta.36 terms (#141)", async () => {
  const { x, l } = await setup();
  const beta = { ...l, schema: 11 };
  const m33 = structuredClone({ ...l, schema: 12 });
  m33.clubs.find((c) => c.id === m33.user).openingAdjustment = -250000;
  x.roster(m33, m33.user)[0].contract.next = { salary: 3000000, years: 2 };

  const tester = { ...structuredClone(l), schema: 12 };
  const minor = x.roster(tester, tester.user, "minors")[0];
  minor.contract.minorSalary = x.affiliateSalary(minor.contract.salary);

  for (const career of [beta, m33, tester]) {
    const encoded = JSON.stringify(career);
    const saved = JSON.parse(encoded);
    const opened = x.checkLeague(saved);
    assert.deepEqual(opened, { ...JSON.parse(encoded), schema: 15 });
    assert.equal(JSON.stringify(saved), encoded);
    assert.deepEqual(x.checkLeague(JSON.parse(JSON.stringify(opened))), opened);
  }

  const damaged = structuredClone(tester);
  damaged.players[minor.id].contract.minorSalary = minor.contract.salary;
  assert.throws(() => x.checkLeague(damaged));
  damaged.players[minor.id].contract.minorSalary = minor.contract.minorSalary;
  damaged.affiliate.benches = { [l.user]: { lines: { goalies: [] } } };
  assert.throws(() => x.checkLeague(damaged));
});
