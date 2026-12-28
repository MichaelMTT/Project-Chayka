const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "market", "season"].map((n) => import(f + n + ".mts")),
    )),
  );

test("growth comes on five days, never on a skipped one, and adds up to a year", async () => {
  const x = await load();
  const days = x.growthDays(2026);
  assert.equal(Object.keys(days).length, 5);
  assert.ok(Math.abs(Object.values(days).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  const grown = (steps) => {
    const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 9 });
    const young = Object.values(l.players).filter((p) => p.clubId && x.ageOf(l, p) < 23);
    const sum = () => young.reduce((n, p) => n + x.overall(p), 0) / young.length;
    const from = sum();
    for (const s of steps) x.develop(l, s);
    return sum() - from;
  };
  const monthly = grown(Array(12).fill(1)),
    five = grown(Object.values(days).map((s) => s * 12));
  assert.ok(monthly > 0.7 && Math.abs(monthly - five) < 0.5, `${monthly} and ${five}`);
});

test("the cap rises after the playoffs, and old careers without the rule keep theirs", async () => {
  const x = await load();
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    seed: 9,
    capPath: "Steady",
  });
  x.raiseCap(l);
  assert.equal(l.config.cap, 108_200_000);
  assert.equal(l.config.minimum, 885_000);
  assert.ok(Object.values(l.players).every((p) => !p.contract || p.contract.salary >= 885_000));
  delete l.config.capGrowth;
  x.raiseCap(l);
  assert.equal(l.config.cap, 108_200_000);
});
