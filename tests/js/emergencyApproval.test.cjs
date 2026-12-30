const test = require("node:test"),
  assert = require("node:assert/strict");
const fixture = require("./emergencyFixture.cjs");
test("emergency contracts require a current one-time review after reload", async () => {
  const { l, x } = await fixture();
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const reload = (n) => x.checkLeague(JSON.parse(JSON.stringify(n)));
  const before = JSON.stringify(l);
  for (const input of [l, x.letAssistantRun(l, true), x.letAssistantRun(l, false)]) {
    const n = reload(input);
    const { league, note } = await x.advance(n, quickEngine, "week");
    assert.match(note, /short of goalies/);
    assert.equal(league.date, l.date);
    assert.deepEqual(league.moves, n.moves);
    assert.equal(league.rng, n.rng);
  }
  const plan = x.rosterPlan(l);
  const { playerId: id, kind, reason } = plan.steps[0];
  assert.equal(kind, "sign");
  assert.match(reason, /one year at \$850,000/);
  assert.throws(() => x.applyRosterPlan(l, [], plan), /review/i);
  assert.throws(() => x.applyRosterPlan(l, [id], plan, [id]), /review/i);
  for (const change of [
    (n) => (n.config.minimum += 10000),
    (n) => (n.user = n.clubs.find((c) => c.id !== n.user).id),
    (n) => (n.players[id].injury = { description: "Knee", until: x.addDays(n.date, 30) }),
    (n) => (n.talks[id] = { until: x.addDays(l.date, 7) }),
    (n) => (n.bids = [{ playerId: id }]),
    (n) => (n.config.cap = x.payroll(n, n.user).used),
    (n) => (n.id += "other"),
  ]) {
    const n = structuredClone(l);
    change(n);
    assert.throws(() => x.applyRosterPlan(n, [], plan, [id]), /review/i);
  }
  const done = reload(x.applyRosterPlan(reload(l), [], plan, [id]));
  assert.equal(done.players[id].status, "club");
  assert.equal(done.players[id].contract.salary, l.config.minimum);
  assert.equal(done.players[id].contract.years, 1);
  assert.equal(done.players[id].contract.oneWay, true);
  assert.equal(done.players[id].contract.minorSalary, undefined);
  assert.equal(x.blocker(done), null);
  assert.deepEqual(x.tend(done), []);
  assert.throws(() => x.applyRosterPlan(done, [], plan, [id]), /review/i);
  assert.equal(JSON.stringify(l), before);
});
test("full contract book and insufficient cap give a reason without adding a contract", async () => {
  const { x, l } = await fixture();
  const tight = structuredClone(l);
  tight.config.cap = x.payroll(l, l.user).used;
  const full = structuredClone(l);
  while (!x.fullBook(full, full.user) && full.hearings.length < 50)
    full.hearings.push({ clubId: l.user });
  for (const [n, re] of [
    [tight, /salary cap/],
    [full, /50/],
  ]) {
    const plan = x.rosterPlan(n);
    assert.match(plan.blocked, re);
    assert.throws(
      () =>
        x.applyRosterPlan(
          n,
          [],
          plan,
          plan.steps.map((s) => s.playerId),
        ),
      /review/i,
    );
    assert.deepEqual(x.tend(n), []);
  }
});

test("an automatic recall must fit the negotiated NHL charge after affiliate relief", async () => {
  const { x, l } = await fixture();
  const goalie = x.roster(l, l.user, "minors").find((p) => p.position === "G");
  goalie.injury = null;
  goalie.contract = { salary: 1700000, minorSalary: 175000, years: 2 };
  const cost = x.recallCost(l, goalie);
  assert.equal(cost, 1700000);
  l.config.cap += cost - 1 - x.payroll(l, l.user).space;
  assert.deepEqual(x.tend(l), []);
  assert.equal(l.players[goalie.id].status, "minors");
  assert.match(x.rosterPlan(l).blocked, /salary cap/);
  l.config.cap++;
  assert.equal(x.tend(l)[0].playerId, goalie.id);
  assert.equal(x.payroll(l, l.user).space, 0);
});
