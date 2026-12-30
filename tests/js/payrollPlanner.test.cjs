const test = require("node:test");
const assert = require("node:assert/strict");

async function start() {
  const root = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "payrollPlanner", "season"].map(
        (n) => import(root + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 37,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    capPath: "Steady",
    floor: 0,
  });
  for (const p of Object.values(l.players)) if (p.contract) delete p.contract.clause;
  return { x, l };
}

test("M37 recall, trade and buyout previews use live rules and leave the career unchanged", async () => {
  const { x, l } = await start();
  const farm = x.roster(l, l.user, "minors")[0];
  assert.throws(() => x.previewPayrollMove(l, { kind: "Recall", id: farm.id }), /roster is full/i);
  l.config.roster++;
  const foe = l.clubs.find((c) => c.id !== l.user).id;
  const outgoing = x.roster(l, l.user)[0],
    incoming = x.roster(l, foe)[0];
  outgoing.contract.salary = incoming.contract.salary;
  const deal = {
    id: "test",
    date: l.date,
    clubs: [l.user, foe],
    players: [[outgoing.id], [incoming.id]],
    picks: [[], []],
  };
  // Pick a legal offer using the same judge the desk uses.
  for (const p of x.roster(l, l.user)) {
    deal.players[0] = [p.id];
    if (x.judge(l, deal).ok) break;
  }
  assert.ok(x.judge(l, deal).ok);
  const before = JSON.stringify(l);
  for (const [move, actual] of [
    [{ kind: "Recall", id: farm.id }, x.callUp(l, farm.id)],
    [{ kind: "Trade", deal }, x.trade(l, deal)],
    [{ kind: "Buyout", id: outgoing.id }, x.buyout(l, outgoing.id)],
  ]) {
    assert.deepEqual(x.previewPayrollMove(l, move), actual);
    for (const path of x.paths) {
      const row = x.payrollPlan(l, path, move).seasons[0];
      assert.equal(row.space, x.payroll(actual, l.user).space);
    }
  }
  assert.equal(JSON.stringify(l), before);
});

test("M37 projects unsigned and signed commitments through July without revealing the seeded cap", async () => {
  const { x, l } = await start();
  const p = x.roster(l, l.user)[0];
  p.contract = { salary: 2_000_000, years: 1, entry: false };
  const move = { kind: "Extension", id: p.id, salary: 3_500_000, years: 2 };
  const before = JSON.stringify(l);
  const base = x.payrollPlan(l, "Base");
  const plan = x.payrollPlan(l, "Base", move);
  assert.equal(plan.seasons[0].used, base.seasons[0].used);
  assert.equal(plan.seasons[1].used - base.seasons[1].used, move.salary);
  assert.equal(plan.seasons[2].used - base.seasons[2].used, move.salary);
  assert.equal(plan.seasons[3].used, base.seasons[3].used);
  const next = x.previewPayrollMove(l, move);
  assert.deepEqual(next.players[p.id].contract.next, { salary: move.salary, years: 2 });
  x.raiseCap(next);
  assert.equal(plan.seasons[1].cap, next.config.cap);
  next.date = "2027-06-30";
  next.phase = "Draft";
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const { league: rolled } = await x.advance(next, quickEngine, "day");
  assert.equal(rolled.phase, "Free agency");
  assert.equal(x.contractSeason(rolled), plan.seasons[1].year);
  assert.equal(rolled.players[p.id].contract.salary, move.salary);
  assert.equal(x.payroll(rolled, l.user).used, plan.seasons[1].used);

  const low = x.payrollPlan(l, "Low", move),
    high = x.payrollPlan(l, "High", move);
  assert.ok(low.seasons[4].cap < plan.seasons[4].cap);
  assert.ok(high.seasons[4].cap > plan.seasons[4].cap);
  assert.equal(JSON.stringify(l), before);
});
