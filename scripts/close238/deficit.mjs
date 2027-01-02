// Synthetic training only. Never change a possession or the random stream.
import { LiveMatch as Lab } from "../../trials/sprint238/live.mts";
import { needed } from "./needed.mjs";
import { games, play, route } from "./play.mjs";
const { fire, plane, flyShot } = Lab.prototype;
const meta = new WeakMap(),
  rows = {};
let gamesPlayed = 0;
Lab.prototype.fire = function (p, t, type, press, view, breakaway) {
  const rebound = this.tick < this.rebound;
  fire.call(this, p, t, type, press, view, breakaway);
  const a = this.flight;
  if (a?.kind !== "shot" || a.start !== this.tick) return;
  const key = a.blocker
    ? "blocked"
    : !a.keeper
      ? "empty"
      : a.outcome === "missed"
        ? "miss"
        : "occupied";
  rows[key] = (rows[key] ?? 0) + 1;
  if (key === "occupied")
    meta.set(a, {
      expect: needed(this, a, press, view, rebound),
      distance: view.distance,
      min: Infinity,
      ideal: false,
      early: false,
    });
};
Lab.prototype.plane = function (a, g, ...args) {
  const h = plane.call(this, a, g, ...args),
    r = meta.get(a);
  if (!r) return h;
  // Upper envelope at the engine's sampled planes along this exact keeper path.
  // Even allow fully compact passive cover and full extension simultaneously.
  const n = a.end - a.start,
    step = this.tick - a.start - 1,
    alpha = Math.min(1, Math.max(0, n * h.u - step));
  const origin = a.previous ?? g;
  const dx = h.x - origin.x - alpha * (g.x - origin.x),
    dy = h.y - origin.y - alpha * (g.y - origin.y);
  const sep = Math.hypot(dx, dy),
    grade = 0.3 * this.labDelta(g, h.key),
    drop = 0.6 * this.low238(g);
  r.possible ||=
    h.z < 1.1
      ? sep <= 3.6 + grade
      : (sep <= 1.35 && h.z <= 3.3 - drop) ||
        (sep <= 0.45 && h.z <= 4.2 - drop) ||
        Math.hypot(sep - 1.35, h.z - 2) <= 1.6 + grade;
  const residual = h.separation - h.reach;
  if (residual < r.min) {
    Object.assign(r, {
      min: residual,
      zone: h.key,
      height: h.z,
      available: a.seconds * h.u - this.delay(a, g),
      phase: Math.max(
        0,
        Math.min(
          1,
          1 -
            9 *
              Math.min(
                a.seconds * h.u - this.delay(a, g),
                a.sight.distance / 98 - 0.08 - 0.09 * a.sight.cover,
              ),
        ),
      ),
    });
  }
  r.ideal ||= plane.call(this, { ...a, read: 0 }, g).saved;
  r.early ||= plane.call(this, { ...a, sight: { ...a.sight, cue: { at: 0, cover: 0 } } }, g).saved;
  return h;
};
Lab.prototype.flyShot = function (a) {
  const v = flyShot.call(this, a),
    r = meta.get(a);
  if (!r || this.tick < a.end) return v;
  const goal = +(a.outcome === "goal");
  const visibility =
    a.sight.cover === 0
      ? "clear"
      : a.sight.cover < 1
        ? "partial"
        : a.sight.cue
          ? "revealed"
          : "blind";
  const range =
    r.distance < 15 ? "near" : r.distance < 25 ? "mid" : r.distance < 40 ? "far" : "point";
  for (const key of [
    "total",
    visibility,
    range,
    a.type,
    a.type + " " + visibility,
    a.screened ? "screenTag" : "outsideTag",
    a.rebound ? "rebound" : "first",
    r.phase === 0 ? "open" : r.phase === 1 ? "closed" : "transition",
    r.available <= 0 ? "tooLate" : r.available < 1 / 9 ? "short" : "time",
    r.height < 1.1 ? "low" : r.height < 3.3 ? "middle" : "high",
    r.distance < 25 && Math.abs(a.from.y) < r.distance / 2 ? "slot" : "other",
    a.breakaway ? "break" : "normal",
    range + " " + visibility,
  ]) {
    const row = (rows[key] ??= [0, 0, 0, 0, 0, 0, 0, 0]);
    row[0]++;
    row[1] += goal;
    row[2] += r.expect;
    row[3] += goal * r.ideal;
    row[4] += goal * r.early;
    row[7] += +(goal && !r.possible);
    row[5] += +(goal && r.min < 0.15);
    row[6] += +(goal && r.min > 1);
  }
  return v;
};
for (let seed = 9271001; seed <= 9271032; seed++)
  for (const game of games(seed)) {
    await play(game, seed, "profile");
    gamesPlayed++;
  }
console.log(
  route.info.version,
  gamesPlayed,
  "n goals expected zeroRead clearDelay within0.15 beyond1 outsideEnvelope",
);
for (const [k, v] of Object.entries(rows))
  console.log(k, ...(Array.isArray(v) ? v.map(Math.round) : [v]));
