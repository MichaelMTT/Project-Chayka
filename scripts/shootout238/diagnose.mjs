// Why no spread passed. Development seeds only, trial engine at 3.5 degrees, nothing is tuned here.
// Each release is answered again with the keeper or the target replaced, everything else the same.
import assert from "node:assert/strict";
import { load, setups, shootout } from "./lab.mjs";
const { LiveMatch } = await import("../../trials/shootout238-3.5/live.mts");
const rows = {},
  replay = [];
const add = (k, saved) => {
  const r = (rows[k] ??= [0, 0]);
  r[0] += saved;
  r[1]++;
};
let lag = 0,
  lags = 0,
  dekeLag = 0,
  dekes = 0,
  distance = 0;
const { release238 } = LiveMatch.prototype;
LiveMatch.prototype.release238 = function (p, g, d) {
  release238.call(this, p, g, d);
  const a = this.so.shot,
    at = { x: g.x, y: g.y, vx: g.vx, vy: g.vy, tx: g.tx, ty: g.ty, effort: g.effort };
  const depth = Math.max(0.5, 89 - g.x * d),
    out = 89 - a.from.x * d;
  const angle = (a.from.y * depth) / out;
  const off = Math.abs(g.y - angle);
  lag += off;
  lags++;
  distance += out;
  if (this.so.deke) ((dekeLag += off), dekes++);
  // Plays this flight out on a copy, with the same code as the real attempt.
  const answer = (y, to, rise, still) => {
    const s = structuredClone({ from: a.from, previous: { x: at.x, y } });
    const b = { ...a, ...s, to, rise, outcome: "pending", sight: undefined };
    const tick = this.tick,
      puck = { ...this.puck };
    Object.assign(g, at, { y, ...(still && { vx: 0, vy: 0 }) });
    this.flight = b;
    this.observe238(b, g);
    let saved = false;
    while (this.tick < b.end && !saved) {
      this.tick++;
      this.tend(this.teams[g.i], -d);
      this.push(g, 13, 34, Math.abs(g.ty - g.y) > 0.4 ? this.labDelta(g, "lateralSpeed") : 0);
      const u = (this.tick - b.start) / (b.end - b.start);
      Object.assign(this.puck, {
        x: b.from.x + (to.x - b.from.x) * u,
        y: b.from.y + (to.y - b.from.y) * u,
        z: u * rise,
      });
      this.observe238(b, g);
      saved = this.plane(b, g).saved;
      b.previous = { x: g.x, y: g.y };
    }
    this.tick = tick;
    Object.assign(this.puck, puck);
    Object.assign(g, at);
    this.flight = a;
    return saved;
  };
  // Corners where the shooter aims, and an even grid over the whole net.
  const line = a.to.x;
  const grid = [];
  for (let y = -2.7; y <= 2.71; y += 0.9)
    for (const z of [0.3, 1.2, 2.1, 3, 3.7]) grid.push([{ x: line, y }, z]);
  const kind = this.so.deke ? "deke" : "shot";
  for (const [who, y, still] of [
    ["as played", at.y, false],
    ["keeper exactly on his angle", angle, true],
  ]) {
    if (a.outcome === "pending") {
      const saved = answer(y, a.to, a.rise, still);
      if (who === "as played") replay.push([a, saved]);
      add(`${kind}, ${who}, chosen spot`, saved);
    }
    for (const [to, z] of grid)
      add(`${kind}, ${who}, anywhere in the net`, answer(y, to, z, still));
  }
};
for (const c of setups(9520001, 9520008)) shootout(LiveMatch, load(c.setup, c.seed));
// The copy answers exactly as the real attempt did.
for (const [a, saved] of replay) assert.equal(a.outcome === "saved", saved);
console.log("releases", lags, "puck feet out", +(distance / lags).toFixed(1));
console.log("keeper off his angle, feet", {
  shots: +((lag - dekeLag) / (lags - dekes)).toFixed(2),
  dekes: +(dekeLag / dekes).toFixed(2),
});
for (const [k, [s, n]] of Object.entries(rows))
  console.log(k, "saves", +(s / n).toFixed(3), "of", n);
