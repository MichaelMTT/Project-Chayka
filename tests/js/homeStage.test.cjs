// Home during the playoffs, for a club that is in them and one that is not.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
test("Home names the stage of a game and shows the statistics a club has", async () => {
  const x = Object.assign(
    {},
    ...(await Promise.all(["create", "season"].map((n) => import(f + n + ".mts")))),
    await import("../../scripts/quick.mjs"),
  );
  let l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 4 });
  for (let i = 0; i < 40 && l.phase !== "Playoffs"; i++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    l = (await x.advance(l, x.quickEngine, "week")).league;
  }
  assert.equal(l.phase, "Playoffs");
  const inside = l.series[0].clubs[0],
    outside = l.clubs.find((c) => !l.series.some((s) => s.clubs.includes(c.id))).id;
  const last = (id) => l.schedule.filter((g) => !g.series && [g.home, g.away].includes(id)).at(-1);
  assert.equal(x.stageOf(l, last(outside)), "Regular season");
  assert.equal(x.linesNow(l, outside), l.stats);
  // Before and after the first playoff game
  const [g] = l.schedule.filter((q) => q.series && [q.home, q.away].includes(inside));
  assert.equal(x.stageOf(l, g), "Conference finals");
  delete g.result;
  const others = l.schedule.filter((q) => q !== g && q.series && [q.home, q.away].includes(inside));
  l.schedule = l.schedule.filter((q) => !others.includes(q));
  assert.equal(x.linesNow(l, inside), l.stats);
  g.result = { score: [2, 1], finish: "REG" };
  assert.equal(x.linesNow(l, inside), l.playoffStats);
  // A game to come belongs to the phase the career is in.
  const next = { ...last(outside), result: undefined };
  assert.equal(x.stageOf({ ...l, phase: "Training camp" }, next), "Training camp");
});
