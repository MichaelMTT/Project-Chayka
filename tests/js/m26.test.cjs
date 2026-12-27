const test = require("node:test");
const assert = require("node:assert/strict");

test("M26: new leagues default to 42 home and 42 road games and respect custom lengths", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const config = { ...defaultConfig(), seed: 26 };
  for (const [settings, games] of [
    [config, 84],
    [{ ...config, games: 82 }, 82],
  ]) {
    const league = createLeague(settings);
    assert.equal(league.schedule.length, (32 * games) / 2);
    for (const club of league.clubs) {
      const dates = league.schedule.filter((g) => g.home === club.id || g.away === club.id);
      assert.equal(dates.length, games);
      assert.equal(new Set(dates.map((g) => g.date)).size, games);
      assert.equal(dates.filter((g) => g.home === club.id).length, games / 2);
    }
  }
});

const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "market", "season", "storage", "restricted", "records"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), seed: 26, clubs: 8, playoffClubs: 4, games: 28 });

test("M26: schema 5 keeps the previous schedule, terms and waiver rules on repeated loads", async () => {
  const x = await load(),
    l = small(x);
  const old = x.checkLeague({ ...l, schema: 5 });
  assert.equal(old.config.nhlRules, false);
  assert.deepEqual(x.checkLeague(old), old);
  assert.deepEqual(old.schedule, l.schedule);
  assert.throws(() => x.checkLeague({ ...l, config: { ...l.config, nhlRules: "yes" } }));
  const own = x.roster(l, l.user)[0],
    free = Object.values(l.players).find((p) => p.status === "free");
  assert.equal(x.maxTerm(old, own, l.user), 8);
  assert.equal(x.sheetTerm(old), 7);
  assert.equal(x.maxTerm(l, own, l.user), 7);
  assert.equal(x.sheetTerm(l), 6);
  assert.equal(x.maxTerm(l, free, l.user), 6);
  assert.throws(() => x.offerContract(l, free.id, { salary: 1000000, years: 7 }), /6 years/);
  own.contract.years = 1;
  assert.throws(() => x.offerContract(l, own.id, { salary: 1000000, years: 8 }), /7 years/);
  own.contract.entry = true;
  own.birth = "1990-01-01";
  assert.equal(x.needsWaivers(old, own), false);
});

test("M26: division leaders face opposite wild cards, even with five qualifiers from one division", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 26 });
  const { divisionPairs } = await import("../../src/renderer/sim/franchise/postseason.mts");
  const ids = l.clubs.filter((c) => c.conference === l.clubs[0].conference).map((c) => c.id);
  const [a, b, c, d, e, , , , f, g, h] = ids;
  assert.deepEqual(divisionPairs(l, ids), [
    [a, e],
    [b, c],
    [f, d],
    [g, h],
  ]);
  x.openPlayoffs(l);
  assert.equal(new Set(l.series.flatMap((s) => s.clubs)).size, 16);
  l.config.nhlRules = false;
  assert.equal(divisionPairs(l, ids), undefined);
});
test("M26: lottery weights, repeat winners, ten-place ceiling and playoff picks", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 26 });
  const { lottery, combinations, leagueDraft } =
    await import("../../src/renderer/sim/franchise/postseason.mts");
  assert.equal(combinations[0], 185);
  assert.equal(
    combinations.reduce((a, b) => a + b),
    1000,
  );
  const ids = l.clubs.slice(0, 16).map((c) => c.id);
  for (let seed = 1; seed <= 1000; seed++) {
    l.rng = seed * 987653;
    l.lotteryWins = [
      { year: l.season - 1, id: ids[2] },
      { year: l.season - 4, id: ids[2] },
    ];
    const order = lottery(l, ids);
    assert.equal(new Set(order).size, 16);
    assert.ok(order.indexOf(ids[2]) >= 2);
    order.forEach((id, i) => assert.ok(ids.indexOf(id) - i <= 10));
  }
  x.openPlayoffs(l);
  const clubs = l.series.slice(0, 2).map((s) => s.clubs[0]);
  l.series.push({ round: 4, clubs, winner: clubs[0] });
  leagueDraft(l);
  assert.deepEqual(l.draft.order.slice(-2), [clubs[1], clubs[0]]);
});

test("M26: first signing age, goalie limits and the eleven-game clock", async () => {
  const x = await load(),
    l = small(x),
    p = x.roster(l, l.user)[0];
  p.position = "C";
  p.firstDeal = { season: l.season - 2, age: 22 };
  l.stats[p.id] = { gp: 69 };
  assert.equal(x.needsWaivers(l, p), false);
  l.playoffStats[p.id] = { gp: 1 };
  assert.equal(x.needsWaivers(l, p), true);
  p.position = "G";
  p.firstDeal = { season: l.season - 3, age: 18 };
  assert.equal(x.needsWaivers(l, p), false);
  p.firstDeal.eleven = l.season - 3;
  p.position = "C";
  assert.equal(x.needsWaivers(l, p), true);
  p.position = "G";
  assert.equal(x.needsWaivers(l, p), false);
  l.stats[p.id].gp = 79;
  assert.equal(x.needsWaivers(l, p), true);
  p.firstDeal = { age: 25, season: l.season - 1 };
  assert.equal(x.needsWaivers(l, p), true);
  assert.throws(() =>
    x.checkLeague({ ...l, players: { ...l.players, [p.id]: { ...p, firstDeal: { age: 4 } } } }),
  );
});

test("M26: CPU cuts go on the wire overnight, old clubs still assign immediately", async () => {
  const x = await load();
  for (const modern of [true, false]) {
    const l = small(x),
      id = l.clubs.find((c) => c.id !== l.user).id;
    l.config.nhlRules = modern;
    const spare = x.roster(l, id, "minors").find((p) => p.position !== "G");
    spare.status = "club";
    for (const p of x.roster(l, id)) {
      delete p.contract.clause;
      p.firstDeal = { age: 20, season: l.season - 7 };
    }
    x.upkeep(l, id);
    assert.equal(x.payroll(l, id).count, 23);
    assert.equal(l.waivers.length, Number(modern));
    if (modern) {
      const w = l.waivers[0];
      assert.equal(w.clubId, id);
      x.settleWaivers(l, []);
      assert.equal(l.waivers.length, 1);
      l.date = x.addDays(l.date, 1);
      x.settleWaivers(l, []);
      assert.equal(l.players[w.playerId].status, "minors");
    }
  }
});

test("M26: affiliate contracts count toward 50 and the user must meet the floor", async () => {
  const x = await load(),
    l = small(x);
  const p = x.roster(l, l.user, "minors")[0];
  while (x.payroll(l, l.user).contracts < 50) {
    const id = "reserve" + Object.keys(l.players).length;
    l.players[id] = { ...p, id };
  }
  const free = Object.values(l.players).find((p) => p.status === "free");
  assert.match(x.canTalk(l, free, l.user), /50/);
  l.config.floor = x.payroll(l, l.user).used + 1;
  assert.match(x.blocker(l).text, /floor/);
  l.config.nhlRules = false;
  assert.equal(x.canTalk(l, free, l.user), null);
  assert.equal(x.blocker(l), null);
});
