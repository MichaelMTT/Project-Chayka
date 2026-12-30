const test = require("node:test"),
  assert = require("node:assert/strict");
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "offers", "storage", "office", "importer", "season"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: 26,
  });
  const p = Object.values(l.players).find((p) => p.status === "free" && x.twoWayEligible(l, p));
  const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
  return { l, x, p, reload };
}
test("two-way pay is negotiated separately from assignment, waivers and recall", async () => {
  const { l, x, p, reload } = await setup();
  const before = x.payroll(l, l.user);
  const offer = { salary: 1700000, minorSalary: 175000, twoWay: true, years: 2, assign: true };
  for (const minorSalary of [0, 59999, 1.5, 1700000, NaN])
    assert.throws(() => x.offerContract(l, p.id, { ...offer, minorSalary }), /AHL/);
  assert.throws(() => x.offerContract(l, p.id, { ...offer, twoWay: false }), /two-way/);
  const n = reload(x.offerContract(l, p.id, offer).league),
    q = n.players[p.id];
  assert.equal(q.contract.minorSalary, 175000);
  assert.equal(x.offersTo(n, p.id)[0].minorSalary, 175000);
  assert.match(x.dealText(n, q), /175,000 AHL/);
  assert.equal(x.onWaivers(n, q), x.needsWaivers(n, q));
  const one = structuredClone(q);
  delete one.contract.minorSalary;
  one.contract.oneWay = true;
  assert.equal(x.needsWaivers(n, q), x.needsWaivers(n, one));
  n.waivers = [];
  q.status = "minors";
  const wages = x.forecast(n).out.players;
  assert.equal(x.payroll(n, n.user).used, before.used);
  assert.equal(x.recallCost(n, q), offer.salary);
  n.config.roster = 30;
  const up = x.callUp(n, p.id);
  assert.equal(x.forecast(up).out.players - wages, 1525000);
  assert.equal(x.payroll(up, n.user).used - before.used, offer.salary);
  const down = x.sendDown(up, p.id);
  assert.equal(x.needsWaivers(down, down.players[p.id]), x.onWaivers(down, down.players[p.id]));
  const old = structuredClone(n);
  delete old.players[p.id].contract.minorSalary;
  assert.equal(x.forecast(reload(old)).out.players - wages, 1525000);
  old.players[p.id].contract.oneWay = true;
  assert.equal(
    x.payroll(old, n.user).used - before.used,
    offer.salary - (n.config.nhlRules ? n.config.minimum + 375000 : x.buried),
  );
  const other = n.clubs.find((c) => c.id !== n.user).id;
  const baseline = x.forecast({ ...n, user: other }).out.players;
  q.contract.retained = [{ amount: 850000, years: 2, clubId: other }];
  assert.equal(x.forecast(n).out.players, wages - 87500);
  assert.equal(x.forecast({ ...n, user: other }).out.players - baseline, 87500);
  assert.equal(x.payroll(n, other).retained, 850000);
});
test("two-way extension follows a trade and takes effect only in July", async () => {
  const { l, x, reload } = await setup();
  const p = x.roster(l, l.user, "minors").find((p) => x.canTalk(l, p, l.user) === null);
  assert.ok(p);
  const current = x.forecast(l).out.players;
  const n = reload(
    x.offerContract(l, p.id, {
      twoWay: true,
      minorSalary: 155000,
      years: x.talksWith(l, p).ask.years,
      salary: 3500000,
    }).league,
  );
  assert.equal(x.forecast(n).out.players, current);
  assert.equal(n.players[p.id].contract.next.minorSalary, 155000);
  const dest = n.clubs.find((c) => c.id !== n.user).id;
  x.swap(n, {
    id: "split",
    date: n.date,
    clubs: [n.user, dest],
    players: [[p.id], []],
    picks: [[], []],
  });
  assert.equal(reload(n).players[p.id].contract.next.minorSalary, 155000);
  const bad = structuredClone(n);
  bad.players[p.id].contract.next.minorSalary = -1;
  assert.throws(() => reload(bad));
  n.date = "2027-06-30";
  n.phase = "Draft";
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const july = reload((await x.advance(n, quickEngine, "day")).league);
  assert.equal(july.players[p.id].contract.minorSalary, 155000);
  assert.equal(july.players[p.id].clubId, dest);
});
test("drafted entry deal has two rates and a draft-class ceiling", async () => {
  const { x, l, reload } = await setup();
  l.phase = "Draft";
  l.date = "2027-06-26";
  const p = Object.values(l.players).find((p) => p.status === "pool");
  Object.assign(p, {
    clubId: l.user,
    status: "rights",
    birth: "2008-04-10",
    drafted: { year: 2027, round: 1, overall: 1, clubId: l.user },
  });
  const { salary, years } = x.asks(l, p, l.user);
  assert.throws(() => x.offerContract(l, p.id, { salary, years, twoWay: false }), /two-way/);
  assert.throws(
    () => x.offerContract(l, p.id, { salary, years, twoWay: true, minorSalary: 87501 }),
    /AHL/,
  );
  const n = reload(
    x.offerContract(l, p.id, { salary, years, twoWay: true, minorSalary: 85000 }).league,
  );
  assert.equal(n.players[p.id].contract.minorSalary, 85000);
  assert.equal(x.payroll(n, n.user).used, x.payroll(l, l.user).used);
});
test("roster file preserves distinct pay terms and leaves unknown pay absent", async () => {
  const { l, x } = await setup();
  const [p, q] = x.roster(l, l.user);
  p.contract.minorSalary = 175000;
  q.contract.oneWay = true;
  const file = x.rosterFileFrom(l),
    read = () => x.readRosterFile(JSON.stringify(file), "test.json");
  const saved = read();
  assert.deepEqual(saved.errors, []);
  const n = x.leagueFromFile(l.config, saved, saved.file.clubs[0].short);
  assert.equal(
    Object.values(n.players).filter((a) => a.contract?.minorSalary === 175000).length,
    1,
  );
  assert.equal(Object.values(n.players).filter((a) => a.contract?.oneWay).length, 1);
  file.players.find((p) => p.minorSalary).oneWay = true;
  assert.ok(read().errors.length);
});
test("counter keeps the proposed affiliate rate and an explicit one-way offer pays the NHL rate", async () => {
  const { x, l, p, reload } = await setup();
  l.config.roster = 30;
  const ask = x.talksWith(l, p).demand;
  const split = { ...ask, twoWay: true, minorSalary: 150000, assign: false };
  const reply = x.offerContract(l, p.id, split);
  assert.equal(reply.reply.answer, "counter");
  const counter = reply.reply.options[0];
  assert.equal(counter.minorSalary, 150000);
  const n = reload(x.offerContract(reply.league, p.id, counter).league);
  assert.equal(n.players[p.id].contract.minorSalary, 150000);
  assert.equal(n.players[p.id].status, "club");
  const straight = reload(x.offerContract(l, p.id, { ...ask, twoWay: false }).league);
  assert.equal(straight.players[p.id].contract.oneWay, true);
  assert.match(x.dealText(straight, straight.players[p.id]), /one-way/);
  const pay = x.forecast(straight).out.players;
  straight.players[p.id].status = "minors";
  assert.equal(x.forecast(straight).out.players, pay);
  const damaged = structuredClone(n);
  damaged.pastOffers[p.id][0].minorSalary = -1;
  assert.throws(() => reload(damaged));
});
