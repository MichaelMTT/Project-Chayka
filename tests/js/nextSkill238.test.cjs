const test = require("node:test");
const assert = require("node:assert/strict");
const { LiveMatch } = require("../../src/renderer/engine/live.mts");
const setup = require("./replayLineup.cjs");
const { syntheticProbe } = require("../../scripts/skillMechanisms.mjs");

// Synthetic 5v5 centre dot. Change only post-curve effective draw skill.
// Taker selection still uses the original sheet. Hold the puck removes the
// second edge check for clean set plays. No gameplay or RNG outside drop().
const event = { scope: "skater", opportunity: "draw contested" };
function sample({ delta = 0, side = 0, bystander = false, decoy = false } = {}) {
  const input = setup(238);
  for (const t of input.teams) {
    t.tactics.drawNeutral = "Hold the puck";
    for (const p of t.players) {
      p.abilities = [];
      p.freshness = 100;
    }
  }
  const match = new LiveMatch(input, false);
  const centres = match.teams.map((t) => match.taker(t));
  for (const p of centres) {
    assert.equal(p.a("draws"), 0);
    assert.equal(p.energy, 100);
    p.effective = { ...p.effective, faceoffs: 75 };
  }
  const intervention = syntheticProbe({ id: "skater.faceoffs", origin: "synthetic", delta }, event);
  if (delta) {
    assert.equal(intervention.target, "skater.draw resolution against opponent");
    const p = bystander ? match.teams[side].ice.find((q) => q !== centres[side]) : centres[side];
    p.effective = { ...p.effective, faceoffs: 75 + intervention.delta };
  }
  if (decoy)
    centres[0].effective = { ...centres[0].effective, shooting: 99, passing: 1, defence: 1 };
  // Deterministic integration of the first random draw over a fixed grid.
  // No advance, fatigue, skating or downstream action between opportunities.
  const grid = 1000;
  let decisions = "";
  for (let k = 0; k < grid; k++) {
    let reads = 0;
    match.rng = () => (reads++ === 0 ? (k + 0.5) / grid : 0.5);
    const prior = centres[0].stat.fow;
    match.phase = "dead";
    match.drop();
    assert.equal(reads, 2);
    assert.equal(match.flight.from, centres[0].stat.fow > prior ? centres[0] : centres[1]);
    decisions += centres[0].stat.fow > prior ? "H" : "A";
  }
  const [home, away] = centres;
  assert.equal(home.stat.fow + away.stat.fow, grid);
  for (const p of centres) {
    assert.equal(match.taker(match.teams[p.i]), p);
    assert.equal(p.stat.fow, match.teams[p.i].t.fow);
    assert.equal(p.stat.fow, centres[1 - p.i].stat.fol);
    assert.equal(p.energy, 100);
  }
  return { wins: home.stat.fow, decisions };
}

test("stock draw resolution responds symmetrically to the active taker's effective faceoffs", () => {
  assert.deepEqual(
    [-10, 0, 10].map((delta) => sample({ delta }).wins),
    [449, 504, 559],
  );
  assert.deepEqual(sample({ delta: 10, side: 1 }), sample({ delta: -10 }));
});

test("unrelated release/pass/defence ratings and a non-taker's faceoffs leave every draw unchanged", () => {
  const neutral = sample();
  assert.deepEqual(sample({ decoy: true }), neutral);
  assert.deepEqual(sample({ delta: 10, bystander: true }), neutral);
  const change = { id: "skater.faceoffs", origin: "synthetic", delta: 10 };
  assert.equal(syntheticProbe(change, { ...event, opportunity: "pass released" }), null);
  assert.equal(syntheticProbe({ ...change, origin: "observation" }, event), null);
});
