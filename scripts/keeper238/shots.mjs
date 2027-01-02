// The same real shots again, with only the keeper changed. Takes every shot that is on target in
// generated games, and plays its flight out on a stand-in keeper with the engine's own code.
import { createLeague, defaultConfig } from "../../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../../src/renderer/sim/franchise/lines.mts";
import { synthetic } from "../sprintSkills238.mts";

export function* games(first, last, count = 4) {
  for (let seed = first; seed <= last; seed++) {
    const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
    for (const g of l.schedule.slice(0, count)) yield { seed, l, g, setup: setupFor(l, g) };
  }
}
export const packet = (setup, seed, arm = "unknown") => ({
  ...structuredClone(setup),
  lab: { schema: 1, recipe: "sprint-1", version: "lab", vector: synthetic(setup, { seed, arm }) },
});
/**
 * One flight against `variant`: { grades: {name: 0-100}, quality }. Skaters keep gliding as they
 * were. Nothing in the match changes and no random number is drawn.
 */
function answer(m, a, { grades = {}, quality } = {}, thinking = false) {
  const t = m.teams[a.keeper.i],
    real = t.goalie,
    g = Object.assign(Object.create(Object.getPrototypeOf(real)), real);
  if (quality !== undefined) g.effective = { ...real.effective, goaltending: quality };
  const keep = { flight: m.flight, tick: m.tick, puck: m.puck, fallen: m.fallen };
  const moving = m.teams.flatMap((u) => u.ice).map((p) => [p, p.x, p.y]);
  const delta = m.labDelta;
  m.labDelta = (p, k) =>
    p === g ? (k in grades ? (grades[k] - 50) / 25 : delta(real, k)) : delta(p, k);
  if (m.fallen?.keeper === real) m.fallen = { ...m.fallen, keeper: g };
  t.goalie = g;
  m.puck = { ...m.puck };
  const b = { ...a, keeper: g, to: { ...a.to }, previous: { ...a.previous }, sight: undefined };
  m.flight = b;
  const d = m.dir(t.i);
  m.observe238(b, g);
  let hit;
  // A carrier's shot is answered later in the same tick, one off a pass or a rebound from the next.
  for (let same = thinking; ; same = false) {
    if (!same) m.tick++;
    for (const [p] of moving) ((p.x += p.vx / 10), (p.y += p.vy / 10));
    if (m.tick % 2 === 0) m.tend(t, d);
    const up = 1 - 0.7 * m.low238(g);
    const wide = Math.abs(g.ty - g.y) > 0.4;
    m.push(g, 13 * up, 34 * up, wide ? m.labDelta(g, "lateralSpeed") : 0, 0);
    const u = (m.tick - b.start) / (b.end - b.start);
    m.puck.x = b.from.x + (b.to.x - b.from.x) * u;
    m.puck.y = b.from.y + (b.to.y - b.from.y) * u;
    m.puck.z = Math.min(1, u) * b.rise;
    m.observe238(b, g);
    hit = m.plane(b, g);
    if (hit.saved || m.tick >= b.end) break;
    b.previous = { x: g.x, y: g.y };
  }
  for (const [p, x, y] of moving) ((p.x = x), (p.y = y));
  Object.assign(m, keep);
  t.goalie = real;
  m.labDelta = delta;
  return hit;
}
/** Calls back with every shot on target and the answers of each variant to it. */
export function replay(LiveMatch, input, variants, each) {
  const m = new LiveMatch(structuredClone(input), false);
  const { fire, flyShot, think } = LiveMatch.prototype;
  const waiting = new Map();
  let thinking = false;
  m.think = function () {
    thinking = true;
    think.call(this);
    thinking = false;
  };
  m.fire = function (p, t, type, press, view, breakaway) {
    const rebound = this.tick < this.rebound;
    fire.call(this, p, t, type, press, view, breakaway);
    const a = this.flight;
    if (a?.kind !== "shot" || a.start !== this.tick || a.outcome !== "pending") return;
    const answers = Object.fromEntries(
      Object.entries(variants).map(([k, v]) => [k, answer(this, a, v, thinking)]),
    );
    waiting.set(a, { view, press, rebound, answers });
  };
  m.flyShot = function (a) {
    flyShot.call(this, a);
    if (a.outcome === "pending" || !waiting.has(a)) return;
    each({ m: this, a, ...waiting.get(a) });
    waiting.delete(a);
  };
  m.run(Infinity, () => {});
  return m;
}
