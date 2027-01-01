const test = require("node:test"),
  assert = require("node:assert/strict");
const lab = require("../../scripts/vectorLab238.mjs"),
  { compile } = require("../../scripts/skillVector238.mts");
const { setupOf } = require("../../scripts/realism-moments-169.mjs");
test("behind-net retrieval uses one existing roll only and preserves release direction, speed, and goalie energy", async () => {
  await lab.engine();
  const s = setupOf("base", 23812);
  function trial(value, side, speed, u, mode = "normal") {
    const data = { reads: {} },
      g = new lab.LiveMatch(s, false, data),
      t = g.teams[side],
      p = t.goalie;
    data.lookup = compile(s, {
      version: 2,
      players: [
        {
          player: p.id,
          skills: {
            "goalie.puckHandling":
              value === null
                ? { kind: "unknown" }
                : { kind: "fictional-prior", value, low: value - 5, high: value + 5 },
          },
        },
      ],
    });
    const x = (mode === "front" ? -84 : -92) * g.dir(side),
      y = mode === "wide" ? 12 : 0;
    g.clock = 50;
    g.phase = "play";
    g.holder = null;
    Object.assign(g.puck, { x, y, vx: 0, vy: 0 });
    Object.assign(p, { x, y, energy: 75 });
    if (mode === "pulled") t.pulled = true;
    if (mode === "icing") g.icing = g.teams[1 - side].side;
    let calls = 0;
    g.rng = () => {
      calls++;
      return u;
    };
    g.goalieHandles(speed);
    assert.equal(p.energy, 75);
    assert.equal(calls, ["pulled", "icing"].includes(mode) ? 0 : 1);
    return { v: [g.puck.vx, g.puck.vy], reads: data.reads, won: data.retrievals?.[side][0].won };
  }
  for (const side of [0, 1])
    for (const speed of [20, 40]) {
      const u = speed === 20 ? 0.125 : 0.032;
      assert.equal(trial(60, side, speed, u).won, false);
      assert.equal(trial(90, side, speed, u).won, true);
      assert.equal(trial(75, side, speed, u).won, trial(null, side, speed, u).won);
      assert.deepEqual(trial(60, side, speed, 0).v, trial(90, side, speed, 0).v);
      for (const mode of ["front", "wide", "pulled", "icing"])
        assert.deepEqual(trial(90, side, speed, u, mode).reads, {});
    }
  assert.throws(() =>
    compile(s, {
      version: 2,
      players: [
        {
          player: s.teams[0].lines.forwards[0][0],
          skills: { "goalie.puckHandling": { kind: "unknown" } },
        },
      ],
    }),
  );
});
