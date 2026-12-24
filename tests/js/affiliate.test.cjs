const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "affiliate", "season", "storage", "records"].map(
        (n) => import(f + "franchise/" + n + ".mts"),
      ),
    )),
    await import(f + "engine/liveEngine.mts"),
    await import(f + "engine/preview.mts"),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });

test("affiliates have a fair schedule and never play twice in a day", async () => {
  const x = await load(),
    l = small(x),
    { schedule } = l.affiliate;
  const n = x.affiliateGames(l),
    seen = new Set();
  for (const g of schedule)
    for (const id of [g.home, g.away]) {
      assert.ok(!seen.has(g.date + id));
      seen.add(g.date + id);
    }
  for (const c of l.clubs)
    assert.equal(schedule.filter((g) => [g.home, g.away].includes(c.id)).length, n);
  assert.ok(schedule.every((g) => g.date < x.seasonDates(l.season).playoffs));
});

test("an affiliate game counts for minor leaguers only and leaves the league alone", async () => {
  const x = await load(),
    l = small(x),
    g = l.affiliate.schedule[0];
  const before = JSON.stringify([l.stats, l.players, l.rng, x.standings(l)]);
  const setup = x.affiliateSetup(l, g),
    r = await x.liveEngine.result(setup);
  x.fileAffiliate(l, g, r);
  assert.equal(JSON.stringify([l.stats, l.players, l.rng, x.standings(l)]), before);
  const ids = Object.keys(l.affiliate.stats);
  assert.ok(ids.length >= 16);
  assert.ok(ids.every((id) => l.players[id].status === "minors"));
  const table = x.affiliateTable(l);
  assert.equal(
    table.reduce((n, t) => n + t.gp, 0),
    2,
  );
  assert.throws(() => x.fileAffiliate(l, g, r), /already/);
  assert.deepEqual(x.tryouts(l, g.home), x.tryouts(l, g.home), "the same tryouts all season");
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(l))));
});

test("the calendar plays affiliate games, also for a club with no minor leaguers", async () => {
  const x = await load(),
    l = small(x);
  for (const p of x.roster(l, l.user, "minors"))
    Object.assign(p, { status: "free", clubId: null, contract: null });
  const { league } = await x.advance(l, x.previewEngine, "month");
  const past = league.affiliate.schedule.filter((g) => g.date < league.date);
  assert.ok(past.length > 0 && past.every((g) => g.score));
  assert.ok(league.affiliate.schedule.filter((g) => g.date >= league.date).every((g) => !g.score));
});
