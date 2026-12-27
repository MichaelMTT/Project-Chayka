// M20: who gets hurt, how easily, and when he is really back.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    await import("../../src/renderer/sim/engine/registry.mts"),
    await import("../../src/renderer/sim/franchise/core.mts"),
    await import("../../src/renderer/sim/franchise/create.mts"),
    await import("../../src/renderer/sim/franchise/injuries.mts"),
    await import("../../src/renderer/sim/franchise/lines.mts"),
    await import("../../scripts/simlab.mjs"),
  );
const small = (x) => x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3 });

test("durability belongs to a player, and few are very fragile", async () => {
  const x = await load();
  const l = small(x);
  const all = Array.from({ length: 4000 }, (_, i) => x.fragility(l, { id: "p" + i }));
  assert.equal(x.fragility(l, { id: "p7" }), all[7]);
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(mean > 0.95 && mean < 1.12, `mean ${mean}`);
  assert.ok(Math.min(...all) >= 0.55 && Math.max(...all) <= 1.8);
  const share = all.filter((v) => v > 1.4).length / all.length;
  assert.ok(share > 0.02 && share < 0.2, `fragile ${share}`);
  const setup = x.setupFor(l, l.schedule[0]);
  for (const t of setup.teams)
    for (const p of t.players) assert.equal(p.fragility, x.fragility(l, p));
});
test("fragile players are hurt more, and a wrong value is refused", async () => {
  const x = await load();
  const count = [0, 0];
  for (let n = 0; n < 60; n++)
    for (const [k, v] of [0.2, 5].entries()) {
      const s = x.labGame("league", n);
      for (const t of s.teams) for (const p of t.players) p.fragility = v;
      count[k] += (await x.engine().result(s)).injuries.length;
    }
  assert.ok(count[1] > count[0] * 4, count.join(" and "));
  const s = x.labGame("league", 1);
  s.teams[0].players[0].fragility = -1;
  await assert.rejects(async () => x.engine().result(s), /fragility/);
});
test("a return date can slip once, two days before, and not for a short injury", async () => {
  const x = await load();
  const l = small(x);
  const hurt = (days, left = 2) =>
    Object.values(l.players).map((p) => ({
      ...p,
      injury: { description: "Shoulder", until: x.addDays(l.date, left), days },
    }));
  const slips = hurt(20)
    .map((p) => x.setback(l, p))
    .filter(Boolean);
  const share = slips.length / Object.keys(l.players).length;
  assert.ok(share > 0.17 && share < 0.35, `share ${share}`);
  for (const v of slips) assert.ok(v >= 3 && v <= 10, String(v));
  assert.ok(hurt(5).every((p) => !x.setback(l, p)));
  assert.ok(hurt(20, 3).every((p) => !x.setback(l, p)));
  assert.ok(hurt(20).every((p) => !x.setback(l, { ...p, injury: { ...p.injury, slipped: true } })));
  // Injuries from careers saved before this existed have no length and keep their date.
  assert.ok(hurt(undefined).every((p) => !x.setback(l, p)));
});
