const test = require("node:test"),
  assert = require("node:assert/strict");
const { auditRestart, classifyReturns } = require("../../scripts/shiftBoundary238.mjs");
test("late penalty preserves stock receipt and excludes the restarted draw from evidence", async () => {
  const { play } = require("../../scripts/vectorLab238.mjs"),
    { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts"),
    { setupFor } = require("../../src/renderer/sim/franchise/lines.mts");
  const l = createLeague({ ...defaultConfig(), seed: 519 }),
    s = structuredClone(setupFor(l, l.schedule[203]));
  s.seed = 512039;
  s.rules = { playoff: false, injuries: false };
  for (const t of s.teams) t.adapts = false;
  const players = s.teams[0].players
    .filter((p) => p.position === "G")
    .map((p) => ({
      player: p.id,
      skills: { "goalie.positioning": { kind: "fictional-prior", low: 53, value: 65, high: 77 } },
    }));
  const g = await play(s, [], { version: 2, players });
  assert.equal(g.exposure.differences, 0);
  assert.equal(g.exposure.postHornTicks, 1);
  const index = g.shifts.findIndex((z) => z.postHorn),
    z = g.shifts[index];
  assert.deepEqual([z.startTick, z.period, ...z.counts], [26314, 2, 4, 5]);
  assert.ok(g.events.some((e) => e.type === "penalty" && Math.round(e.t * 10) === 26202));
  const skip = auditRestart(g);
  assert.equal(skip.size, 1);
  assert.equal(g.events.find((e) => skip.has(e.id)).type, "faceoff");
  assert.throws(() => auditRestart({ ...g, shifts: [...g.shifts, z] }));
  assert.throws(() =>
    auditRestart({ ...g, rows: [...g.rows, { release: { tick: z.startTick } }] }),
  );
  assert.throws(() => auditRestart({ ...g, events: g.events.filter((e) => !skip.has(e.id)) }));
});
test("only verified last-tick penalty returns explain a change in the release group", () => {
  const s = {
    groups: [["a"], ["b"]],
    counts: [1, 1],
    returnCounts: [2, 1],
    goalies: ["c", "d"],
    endTick: 12,
    penalties: ["e", ""],
  };
  const r = { tick: 11, groups: [["a", "e"], ["b"]], goalies: s.goalies, counts: [2, 1] };
  assert.deepEqual(classifyReturns(s, r), ["e"]);
  for (const edit of [
    { groups: [["a", "f"], ["b"]] },
    { tick: 10 },
    { goalies: [null, "d"] },
    { groups: [["a", "a"], ["b"]] },
  ])
    assert.throws(() => classifyReturns(s, { ...r, ...edit }));
});
