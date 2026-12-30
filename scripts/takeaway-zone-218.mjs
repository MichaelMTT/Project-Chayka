// Node 24. Reconstruct each bench's evidence independently from emitted events.
import assert from "node:assert/strict";
import { LiveMatch as Prior } from "../src/renderer/sim/engine/frozen/live-0.25.0/live.mts";
import { LiveMatch } from "../src/renderer/engine/live.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { defaultTactics } from "../src/renderer/sim/engine/contract.mts";
const league = createLeague({ ...defaultConfig(), seed: 911 });
function trace(Engine, s) {
  const game = new Engine(structuredClone(s), false),
    { takeaway, adapt } = game;
  const losses = new Map();
  const r = {
    total: 0,
    wrongZone: 0,
    reads: 0,
    falseReads: 0,
    missedReads: 0,
    falseStarts: 0,
    validStarts: 0,
    awayWrong: 0,
  };
  game.takeaway = function (p, from) {
    const side = from.i,
      t = this.teams[side],
      before = t.robbed;
    takeaway.call(this, p, from);
    const e = this.events.at(-1);
    assert.equal(e.type, "takeaway");
    const key = e.period * 2 + side,
      inside = e.x * this.dir(side) < -25;
    if (inside) losses.set(key, (losses.get(key) ?? 0) + 1);
    r.total++;
    if (t.robbed - before !== Number(inside)) r.wrongZone++;
  };
  game.adapt = function (t, diff, left) {
    const foe = this.teams[1 - t.i],
      deep = ["2-1-2", "2-3"].includes(foe.tactics.forecheck);
    const expected = deep && (losses.get(2 * this.period + t.i) ?? 0) >= 3;
    const was = t.tactics.breakout;
    adapt.call(this, t, diff, left);
    const reverse = t.tactics.breakout === "Reverse";
    r.reads++;
    if (reverse !== expected) {
      if (t.i === 1) r.awayWrong++;
      if (reverse) r.falseReads++;
      else r.missedReads++;
    }
    if (reverse && was !== "Reverse") {
      if (expected) r.validStarts++;
      else r.falseStarts++;
    }
  };
  game.run(Infinity, () => {});
  return {
    ...r,
    goals: game.teams.reduce((a, t) => a + t.score, 0) - Number(game.finish === "SO"),
    shots: game.teams.reduce((a, t) => a + t.t.shots, 0),
    score: game.teams.map((t) => t.score).join("-"),
  };
}
const pairs = [];
for (let i = 0; i < 12; i++) {
  const s = setupFor(league, league.schedule[i]);
  s.seed = 91101 + i;
  for (const t of s.teams) {
    t.adapts = true;
    t.tactics = { ...defaultTactics, forecheck: "2-1-2", breakout: "Stretch pass" };
  }
  const a = trace(Prior, s),
    b = trace(LiveMatch, s);
  assert.equal(b.wrongZone + b.falseReads + b.missedReads, 0);
  pairs.push([a, b]);
  if (a.falseReads + a.missedReads)
    console.log(s.seed, a.score, b.score, a.shots, b.shots, a.falseReads, a.missedReads);
}
for (const i of [0, 1]) {
  const totals = {};
  for (const k of Object.keys(pairs[0][i]))
    if (k !== "score") totals[k] = pairs.reduce((n, p) => n + p[i][k], 0);
  console.log(i ? "current" : "0.25", totals);
  assert.ok(totals.validStarts > 0);
}
