const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "lines", "market", "season"].map(
        (n) => import(f + "franchise/" + n + ".mts"),
      ),
    )),
    await import(f + "engine/preview.mts"),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
const plays = (l, id, date) =>
  l.schedule.some((g) => g.date === date && [g.home, g.away].includes(id));

/** Leaves the club just under the cap, only because of an injured player whose relief ends tomorrow. */
function onRelief(x, l, id) {
  const [hurt, other] = x
    .roster(l, id)
    .filter((p) => p.position !== "G")
    .sort((a, b) => x.hit(b) - x.hit(a));
  hurt.contract.salary = 6_000_000;
  hurt.injury = { description: "Knee", until: x.addDays(l.date, 25) };
  other.contract.salary += x.payroll(l, id).space - 100_000;
  assert.equal(x.payroll(l, id).space, 100_000);
  assert.equal(x.payroll({ ...l, date: x.addDays(l.date, 1) }, id).space, -5_900_000);
  return hurt;
}

test("a computer club is under the cap the day injury relief ends, with or without a game", async () => {
  const x = await load();
  for (const eliminated of [false, true]) {
    const l = small(x);
    l.phase = "Regular season";
    const idle = () =>
      l.clubs.find(
        (c) => c.id !== l.user && !plays(l, c.id, l.date) && !plays(l, c.id, x.addDays(l.date, 1)),
      );
    while (!idle()) l.date = x.addDays(l.date, 1);
    // Earlier games are not part of this test.
    l.schedule = l.schedule.filter((g) => g.date >= l.date);
    const { id } = idle();
    if (eliminated) l.schedule = l.schedule.filter((g) => ![g.home, g.away].includes(id));
    const hurt = onRelief(x, l, id);
    const { league } = await x.advance(l, x.previewEngine, "day");
    assert.equal(league.date, x.addDays(l.date, 1));
    for (const c of league.clubs)
      if (c.id !== league.user) assert.ok(x.payroll(league, c.id).space >= 0, c.id);
    assert.equal(league.players[hurt.id].clubId, id, "the injured player stays");
    assert.ok(x.payroll(league, id).count <= league.config.roster);
    assert.ok(x.repairLines(league, x.clubOf(league, id)).lines, "the club can still dress");
  }
});

test("the user's club is left for the user when injury relief ends", async () => {
  const x = await load(),
    l = small(x);
  l.phase = "Regular season";
  while (plays(l, l.user, l.date)) l.date = x.addDays(l.date, 1);
  l.schedule = l.schedule.filter((g) => g.date >= l.date);
  onRelief(x, l, l.user);
  const own = (n) => x.roster(n, n.user).map((p) => p.id);
  const { league } = await x.advance(l, x.previewEngine, "day");
  assert.deepEqual(own(league), own(l));
  assert.equal(x.payroll(league, league.user).space, -5_900_000);
});
