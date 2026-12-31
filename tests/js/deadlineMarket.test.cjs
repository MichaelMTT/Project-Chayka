const test = require("node:test");
const assert = require("node:assert/strict");
let x;
test.before(async () => {
  x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "market", "deadline", "clubs", "transactions", "storage", "series"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
});
// A deliberately uneven race, determined by club IDs. Only games before the
// deadline are played. The live schedule stays on file for a saved restart.
const league = (x, seed = 26, clubs = 16) => {
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed,
    clubs,
    playoffClubs: clubs / 2,
    games: 42,
  });
  l.date = x.seasonDates(l.season).deadline;
  l.phase = "Regular season";
  for (const g of l.schedule)
    if (g.date < l.date) g.result = { score: g.home < g.away ? [3, 1] : [1, 3], finish: "REG" };
  return l;
};
test("deadline projections use conference places, remaining games and no career RNG", () => {
  const l = league(x, 26, 32);
  const before = JSON.stringify(l);
  const odds = x.deadlineChances(l);
  assert.equal(JSON.stringify(l), before);
  assert.deepEqual(x.deadlineChances(l), odds);
  for (const conference of new Set(l.clubs.map((c) => c.conference))) {
    const teams = l.clubs.filter((c) => c.conference === conference);
    assert.equal(
      teams.reduce((n, c) => n + odds.get(c.id), 0),
      8,
    );
  }
  const even = league(x, 26, 32);
  for (const g of even.schedule) delete g.result;
  assert.ok([...x.deadlineChances(even).values()].some((p) => p > 0 && p < 1));
  const id = l.clubs.find((c) => odds.get(c.id) === 0).id;
  for (const g of l.schedule)
    if (g.home === id || g.away === id)
      g.result = { score: g.home === id ? [3, 1] : [1, 3], finish: "REG" };
  assert.equal(x.deadlineChances(l).get(id), 1);
});
test("same club and roster value an expiring UFA differently in and out of the race", () => {
  const l = league(x);
  const b = l.clubs.find((c) => x.deadlineChances(l).get(c.id) === 0 && c.id !== l.user);
  b.plan = "Building";
  const p = x.roster(l, l.user).find((p) => p.position === "C");
  p.birth = "1996-03-04";
  p.contract = { salary: 1200000, years: 1 };
  const deal = {
    clubs: [l.user, b.id],
    players: [[p.id], []],
    picks: [[], [l.picks.find((k) => k.owner === b.id && k.round === 3).id]],
  };
  const losing = x.judge(l, deal);
  assert.deepEqual(losing, x.closingMarket(l).review(deal));
  const winning = structuredClone(l);
  for (const g of winning.schedule)
    if (g.result && (g.home === b.id || g.away === b.id))
      g.result.score = g.home === b.id ? [3, 1] : [1, 3];
  const live = x.judge(winning, deal);
  assert.deepEqual(live, x.closingMarket(winning).review(deal));
  assert.ok(live.get > losing.get);
  for (const s of [l, winning]) s.players[p.id].contract.next = { salary: 3000000, years: 2 };
  assert.equal(x.judge(l, deal).get, x.judge(winning, deal).get);
  for (const s of [l, winning]) {
    delete s.players[p.id].contract.next;
    s.players[p.id].birth = "2003-03-04";
  }
  assert.equal(x.judge(l, deal).get, x.judge(winning, deal).get);
});
test("deadline calls honour the user, salary, roster, contract, clause and history boundaries", () => {
  const l = league(x),
    again = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const protectedIds = Object.values(l.players)
    .filter((p) => p.clubId && (p.clubId === l.user || !x.availableForTrade(l, p)))
    .map((p) => [p.id, p.clubId]);
  const chances = x.deadlineChances(l);
  x.clubsTrade(l);
  x.clubsTrade(again);
  assert.deepEqual(l.moves, again.moves);
  assert.equal(l.rng, again.rng);
  const trades = l.moves.filter((m) => m.kind === "Trade");
  assert.ok(trades.some((t) => t.text.includes("% of salary kept")));
  const sent = new Set();
  for (const trade of trades) {
    const [buyer, seller] = trade.clubs;
    assert.ok(chances.get(buyer) >= 0.5 && chances.get(seller) < 0.5);
    assert.ok(!trade.clubs.includes(l.user));
    for (const p of trade.participants) {
      assert.ok(!sent.has(p.id));
      sent.add(p.id);
    }
  }
  for (const [id, owner] of protectedIds) assert.equal(l.players[id].clubId, owner);
  for (const { id } of l.clubs) {
    const pay = x.payroll(l, id);
    assert.ok(
      pay.contracts <= x.contractLimit &&
        pay.reserveCount <= x.reserveLimit &&
        pay.count <= l.config.roster,
    );
    assert.ok(pay.space >= 0 && pay.floorShortfall === 0);
    assert.ok(
      x.keptBy(l, id).length <= x.retainLimit.contracts &&
        pay.retained <= l.config.cap * x.retainLimit.cap,
    );
  }
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const rows = x.transactionRows(l);
  assert.deepEqual(x.transactionRows(saved), rows);
  saved.date = x.addDays(saved.date, 1);
  x.clubsTrade(saved);
  assert.deepEqual(x.transactionRows(saved), rows);
});
test("blocked destinations do not produce trades, even with expiring contracts", () => {
  const l = league(x);
  for (const c of l.clubs) c.plan = "Building";
  for (const p of Object.values(l.players))
    if (p.contract) {
      delete p.request;
      p.birth = "1995-01-02";
      p.contract = { salary: p.contract.salary, years: 1, clause: { kind: "NTC" } };
    }
  x.clubsTrade(l);
  assert.ok(!l.moves.some((m) => m.kind === "Trade"));
});
test("advancing through the cutoff records one persistent set of receipts and closes trading", async () => {
  const { managedAdvance } = await import("../../src/renderer/sim/franchise/managedAdvance.mts");
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const l = league(x, 26, 8);
  const cutoff = l.date;
  l.date = x.addDays(cutoff, -1);
  for (const g of l.schedule) if (g.date === l.date) delete g.result;
  const { league: day } = await managedAdvance(l, quickEngine, "day");
  assert.equal(day.date, cutoff);
  const deals = x.transactionRows(day).filter((t) => t.kind === "Trade");
  assert.ok(deals.length);
  const resumed = x.checkLeague(JSON.parse(JSON.stringify(day)));
  const { league: closed } = await managedAdvance(resumed, quickEngine, "day");
  assert.equal(closed.date, x.addDays(cutoff, 1));
  assert.deepEqual(
    x
      .transactionRows(closed)
      .filter((t) => t.kind === "Trade")
      .map((t) => t.text),
    deals.map((t) => t.text),
  );
});
