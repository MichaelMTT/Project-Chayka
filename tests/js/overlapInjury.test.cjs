const test = require("node:test");
const assert = require("node:assert/strict");
async function fixture(farm = false) {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "medical",
        "injuries",
        "season",
        "records",
        "lines",
        "affiliate",
        "storage",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 5,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    injuries: true,
  });
  const g = (farm ? l.affiliate : l).schedule.find((g) => g.home === l.user || g.away === l.user);
  l.date = g.date;
  const setup = farm ? x.affiliateSetup(l, g) : x.setupFor(l, g);
  const id = setup.teams[g.home === l.user ? 0 : 1].lines.forwards[0][1];
  const r = await x.quickEngine.result(setup);
  const p = l.players[id];
  const v = farm ? x.viewOf(l) : l;
  const file = (...episodes) => {
    r.injuries = episodes.map(([description, days]) => ({ player: id, description, days }));
    if (farm) x.fileAffiliate(l, g, r, setup, v);
    else x.recordGame(l, g, r, setup);
    assert.deepEqual(v.players[id].injury, p.injury);
  };
  return { x, l, g, p, id, file, r, setup };
}
const copy = (l) => JSON.parse(JSON.stringify(l));
for (const farm of [false, true])
  for (const longer of [false, true]) {
    test(
      (farm ? "Affiliate" : "Main club") +
        " preserves both injury dates when the new injury is " +
        (longer ? "longer" : "shorter"),
      async () => {
        const { x, l, p, id, file } = await fixture(farm);
        const other = Object.values(l.players).find(
          (q) => q.id !== id && q.clubId === l.user && q.status === p.status,
        );
        const unrelated = (other.injury = {
          description: "Shoulder",
          until: x.addDays(l.date, 8),
          days: 8,
        });
        const ribs = { description: "Bruised ribs", until: x.addDays(l.date, 4), days: 4 };
        const head = { description: "Concussion", until: x.addDays(l.date, 1), days: 1 };
        p.injury = longer ? head : ribs;
        const newOne = longer ? ribs : head;
        assert.equal(x.daysOut(l, p.clubId, newOne.days), newOne.days);
        file([newOne.description, newOne.days]);
        assert.deepEqual(p.injury, { ...ribs, overlapping: [head] });
        assert.deepEqual(other.injury, unrelated);
        const n = x.checkLeague(copy(l)),
          q = n.players[id];
        assert.deepEqual(q.injury, p.injury);
        assert.equal(x.available(n, q), false);
        assert.equal(x.medical(n, q).cleared, false);
        assert.deepEqual(x.medical(n, q).conditions, ["Bruised ribs", "Concussion"]);
        assert.equal(x.conditionsOf(n, q)[1].clearedFrom, head.until);
        n.date = head.until;
        assert.deepEqual(x.medical(n, q).conditions, ["Bruised ribs"]);
        assert.equal(x.available(n, q), false);
        n.date = ribs.until;
        assert.equal(x.medical(n, q), null);
        assert.equal(x.available(n, q), true);
        q.suspension = { games: 1, reason: "test" };
        assert.equal(x.available(n, q), false);
      },
    );
  }
test("a longer tear extends a legacy recovery, remains excluded and is cleared on the return day", async () => {
  const { l, p, id, x, file } = await fixture();
  const previous = (p.injury = { description: "Bruised ribs", until: x.addDays(l.date, 1) });
  const legacy = x.checkLeague(copy(l));
  assert.deepEqual(legacy.players[id].injury, previous);
  file(["Torn ligament", 8]);
  const days = x.daysOut(l, p.clubId, 8);
  assert.deepEqual(p.injury, {
    description: "Torn ligament",
    until: x.addDays(l.date, days),
    days,
    overlapping: [previous],
  });
  const n = x.checkLeague(copy(l));
  n.date = x.addDays(p.injury.until, -1);
  assert.equal(x.medical(n, n.players[id]).cleared, false);
  const recovered = (await x.advance(n, x.quickEngine, "day")).league;
  assert.equal(recovered.players[id].injury, null);
  assert.equal(x.medical(recovered, recovered.players[id]), null);
  assert.ok(recovered.news.some((m) => m.title === p.name + " is healthy"));
});
test("ties preserve the prior setback and all same-game reports without nesting or corrupt dates", async () => {
  const { x, l, p, file, id } = await fixture();
  const prior = (p.injury = {
    description: "Knee",
    until: x.addDays(l.date, 4),
    days: 7,
    slipped: true,
  });
  file(["Bruised foot", 4], ["Concussion", 1]);
  assert.deepEqual(p.injury, {
    ...prior,
    overlapping: [
      { description: "Bruised foot", until: prior.until, days: 4 },
      { description: "Concussion", until: x.addDays(l.date, 1), days: 1 },
    ],
  });
  for (const bad of [
    null,
    {},
    [null],
    [{ description: "Broken wrist", until: x.addDays(l.date, 5) }],
    [{ description: "Head", until: prior.until, overlapping: [] }],
  ]) {
    const n = copy(l);
    n.players[id].injury.overlapping = bad;
    assert.throws(() => x.checkLeague(n), /overlapping injuries/);
  }
});
test("single injuries keep the prior shape, an expired condition cannot be revived", async () => {
  for (const farm of [true, false]) {
    const { x, l, p, file } = await fixture(farm);
    p.injury = { description: "Concussion", until: l.date };
    file(["Shoulder", 12]);
    const days = x.daysOut(l, p.clubId, 12);
    assert.deepEqual(p.injury, { description: "Shoulder", until: x.addDays(l.date, days), days });
  }
});
