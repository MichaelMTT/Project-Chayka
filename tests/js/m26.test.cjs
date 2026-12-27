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
