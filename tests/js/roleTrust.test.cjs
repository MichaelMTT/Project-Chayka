const test = require("node:test"),
  assert = require("node:assert/strict");
const folder = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "roleTrust", "storage", "upgrade", "morale", "season", "leaders"].map(
        (n) => import(folder + n + ".mts"),
      ),
    )),
  );
function fixture(x) {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 218,
  });
  l.phase = "Regular season";
  const p = x
    .roster(l, l.user)
    .filter((p) => p.position === "C")
    .sort((a, b) => x.overall(b) - x.overall(a))[0];
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const day = (i, minutes, injured = false) => {
    l.date = x.addDays("2026-11-01", i * 2);
    const game = { date: l.date, home: l.user, away: other };
    x.watchUsageTrust(l, game, {
      final: { players: { [p.id]: { toi: minutes * 60 } } },
      injuries: injured ? [{ player: p.id }] : [],
    });
  };
  return { l, p, day, other };
}
test("role patience uses complete healthy windows and affects only the existing usage complaint", async () => {
  const x = await load(),
    { l, p, day, other } = fixture(x);
  const ratings = structuredClone(p.ratings),
    rng = l.rng;
  day(0, 21, true);
  day(1, 0);
  assert.equal(p.usageTrust, undefined);
  for (let i = 2; i < 11; i++) {
    day(i, i < 7 ? 20 : 10);
    day(i, 5);
  }
  assert.equal(x.roleObservation(l, p), undefined);
  day(11, 10);
  const seen = x.roleObservation(l, p);
  assert.deepEqual(seen, { date: l.date, before: 20, after: 10, label: "Wearing thin" });
  assert.deepEqual(p.ratings, ratings);
  assert.equal(l.rng, rng);
  const restored = x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l))));
  assert.deepEqual(x.roleObservation(restored, restored.players[p.id]), seen);
  assert.equal(x.roleObservation({ ...l, user: other }, p), undefined);
  assert.equal(x.roleAdjustment({ ...l, user: other }, p), x.roleAdjustment(l, p));
  const noMemory = { ...p, usageTrust: undefined };
  assert.deepEqual(x.moraleReasons(l, p), x.moraleReasons(l, noMemory));
  l.schedule = Array.from({ length: 6 }, (_, i) => ({
    id: "g" + i,
    home: l.user,
    away: other,
    date: x.addDays(l.date, -i - 1),
    result: { score: [2, 1], finish: "REG", goals: [] },
  }));
  const reasons = x.moraleReasons(l, p),
    original = x.moraleReasons(l, noMemory);
  assert.deepEqual(
    reasons.map((r) => r.label),
    original.map((r) => r.label),
  );
  assert.ok(reasons.some((r) => r.label === "Hardly plays"));
  assert.deepEqual(
    reasons.filter((r, i) => r.by !== original[i].by).map((r) => r.label),
    ["Hardly plays"],
  );
  for (let i = 12; i < 32; i++) day(i, 12);
  assert.ok(x.roleAdjustment(l, p) > 0);
  assert.equal(x.roleAdjustment({ ...l, date: "2027-10-01" }, p), 0);
  x.newStart(p);
  assert.equal(p.usageTrust, undefined);
});
test("no attribution to real, undated, ineligible, injured or unsigned players", async () => {
  const x = await load();
  for (const change of [
    { real: true },
    { position: "G" },
    { estimatedBirth: true },
    { status: "minors" },
    { contract: undefined },
    { injury: {} },
    { suspension: {} },
  ]) {
    const { p, day } = fixture(x);
    Object.assign(p, change);
    day(0, 20);
    assert.equal(p.usageTrust, undefined);
  }
});
test("young skaters adapt faster and a new season needs fresh evidence", async () => {
  const x = await load();
  const samples = [19, 34].map((age) => {
    const { p, l, day } = fixture(x);
    p.birth = 2026 - age + "-01-01";
    for (let i = 0; i < 10; i++) day(i, i < 5 ? 20 : 10);
    const score = p.usageTrust.review.patience;
    day(190, 22);
    assert.equal(x.roleObservation(l, p), undefined);
    assert.equal(p.usageTrust.n, 1);
    return score;
  });
  assert.ok(samples[0] < samples[1] && samples[0] >= -3);
});
