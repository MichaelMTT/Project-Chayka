const test = require("node:test");
const assert = require("node:assert/strict");
async function fixture() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "payrollPlanner", "season", "storage"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 26,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    floor: 0,
  });
  x.raiseCap(l);
  l.phase = "Draft";
  l.date = "2027-06-30";
  const p = Object.values(l.players).find((p) => p.status === "pool");
  Object.assign(p, {
    clubId: l.user,
    status: "rights",
    birth: "2008-04-10",
    drafted: { year: 2027, round: 1, overall: 1, clubId: l.user },
  });
  const id = p.id;
  const reload = (league) => x.checkLeague(JSON.parse(JSON.stringify(league)));
  const july = async (league) => (await x.advance(league, quickEngine, "day")).league;
  const offer = (league) => {
    const { salary, years } = x.asks(league, league.players[id], league.user);
    const result = x.offerContract(league, id, { salary, years });
    assert.equal(result.reply.answer, "accept");
    return result.league;
  };
  return { x, l, p, id, reload, july, offer };
}
test("#142 signing a new pick in June or July yields the same first playing season", async () => {
  const { x, l, id, reload, july, offer } = await fixture();
  const june = offer(l);
  const a = june.players[id];
  assert.equal(x.endsIn(june, a), 2030);
  assert.equal(x.payroll(june, l.user).contracts, x.payroll(l, l.user).contracts + 1);
  assert.equal(a.contract.years, 3);
  assert.deepEqual(a.firstDeal, { season: 2027, age: 19 });
  const early = await july(reload(june)),
    late = offer(await july(l));
  const b = early.players[id];
  assert.equal(b.contract.years, 3);
  assert.equal(x.endsIn(early, b), 2030);
  assert.deepEqual(b.firstDeal, late.players[id].firstDeal);
  assert.deepEqual(b.contract, late.players[id].contract);
  assert.equal(x.needsWaivers(early, b), x.needsWaivers(late, late.players[id]));
  assert.equal(x.buyoutCost(b).years, 6);
  assert.equal(x.buyout(early, id).dead.find((d) => d.playerId === id).years, 6);
  const repeat = await july(reload(june));
  assert.equal(early.rng, repeat.rng);
  assert.deepEqual(early.moves, repeat.moves);
});
test("#142 old June saves heal at rollover only, past July and earlier draft classes stay untouched", async () => {
  const { x, l, id, reload, july, offer } = await fixture();
  const old = offer(l);
  old.players[id].firstDeal = { season: 2026, age: 18 };
  const saved = reload(old);
  assert.deepEqual(saved.players[id].firstDeal, old.players[id].firstDeal);
  const fixed = await july(saved);
  assert.equal(fixed.players[id].contract.years, 3);
  assert.deepEqual(fixed.players[id].firstDeal, { season: 2027, age: 19 });
  fixed.players[id].contract.years = 2;
  fixed.players[id].firstDeal = { season: 2026, age: 18 };
  assert.equal(reload(fixed).players[id].contract.years, 2);
  assert.equal(x.endsIn(fixed, fixed.players[id]), 2029);
  old.players[id].drafted.year = 2026;
  assert.equal((await july(old)).players[id].contract.years, 2);
});
test("#142 payroll projects all three seasons, including retained charges after a transfer", async () => {
  const { x, l, id, july, offer } = await fixture();
  const n = offer(l),
    other = n.clubs.find((c) => c.id !== n.user).id;
  const before = JSON.stringify(n);
  const seasons = x.payrollPlan(n, "Base").seasons;
  assert.deepEqual(
    seasons.filter((s) => s.affiliate.some((q) => q.id === id)).map((s) => s.year),
    [2026, 2027, 2028, 2029],
  );
  assert.equal(JSON.stringify(n), before);
  x.swap(n, {
    id: "draft-entry",
    date: n.date,
    clubs: [n.user, other],
    players: [[id], []],
    picks: [[], []],
    retain: { [id]: 0.25 },
  });
  assert.equal(n.players[id].clubId, other);
  const amount = n.players[id].contract.retained[0].amount;
  assert.ok(amount > 0);
  assert.equal(x.payroll(n, n.user).retained, 0);
  const without = structuredClone(n);
  delete without.players[id].contract.retained;
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => x.committed(n, n.user, i) - x.committed(without, n.user, i)),
    [0, amount, amount, amount, 0],
  );
  const next = await july(n);
  assert.equal(next.players[id].contract.retained[0].years, 3);
  assert.equal(x.payroll(next, n.user).retained, amount);
});
test("#142 start follows the draft cohort, independent of waiver age, NHL rules or later slide eligibility", async () => {
  const { x, l, p, id, july, offer } = await fixture();
  for (const [birth, age] of [
    ["2009-09-15", 18],
    ["2008-09-16", 19],
    ["2007-10-29", 20],
    ["2006-01-01", 21],
  ]) {
    p.birth = birth;
    const n = offer(l);
    assert.deepEqual(n.players[id].firstDeal, { season: 2027, age });
    assert.equal((await july(n)).players[id].contract.years, 3);
  }
  l.config.nhlRules = false;
  const n = await july(offer(l));
  assert.equal(n.players[id].contract.years, 3);
  assert.equal(n.players[id].firstDeal, undefined);
});

test("#142 #148 a pending one-year entry deal fills a vacancy only in its playing season", async () => {
  const { x, l, p } = await fixture();
  for (const player of Object.values(l.players))
    if (player.clubId === l.user && player.position === "G") player.status = "minors";
  const before = x.nextLineupCost(l, l.user);
  p.position = "G";
  p.status = "club";
  p.contract = { entry: true, years: 1, salary: l.config.minimum };
  const after = x.nextLineupCost(l, l.user);
  assert.equal(after.vacancies, before.vacancies - 1);
  assert.equal(after.signedCost, before.signedCost + p.contract.salary);
  assert.equal(after.room, before.room);
  const following = x.committed(l, l.user, 2);
  delete p.contract;
  assert.equal(x.committed(l, l.user, 2), following);
});
