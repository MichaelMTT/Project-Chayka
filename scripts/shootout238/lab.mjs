// Shootouts alone, on generated clubs. Starts a level game at the end of overtime, so nothing
// before the first attempt differs between arms. No roster, career or outside data is read.
import { createLeague, defaultConfig } from "../../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../../src/renderer/sim/franchise/lines.mts";
import { synthetic } from "../sprintSkills238.mts";

export function* setups(first, last, count = 4) {
  for (let seed = first; seed <= last; seed++) {
    const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
    for (const g of l.schedule.slice(0, count)) yield { seed, setup: setupFor(l, g) };
  }
}
/** Grades: { side, goalie, keys: {name: value} } replaces those grades for one club's players. */
export function load(setup, seed, { arm = "cohort", grades = [], ratings = [] } = {}) {
  const s = structuredClone(setup);
  const vector = synthetic(s, { seed, arm });
  for (const { side, goalie = false, keys } of grades)
    for (const p of s.teams[side].players) {
      if ((p.position === "G") !== goalie) continue;
      const row = vector.players.find((x) => x.player === p.id);
      for (const [k, value] of Object.entries(keys))
        row.skills[(goalie ? "goalie." : "skater.") + k] = {
          kind: "fictional-prior",
          value,
          low: Math.max(1, value - 25),
          high: Math.min(99, value + 25),
        };
    }
  for (const { side, goalie = false, key, value } of ratings)
    for (const p of s.teams[side].players)
      if ((p.position === "G") === goalie) p.ratings[key] = value;
  return { ...s, lab: { schema: 1, recipe: "sprint-1", version: "lab", vector } };
}
/** Plays the shootout only, or its first attempts. tweak(m) may change the staged match before the first attempt. */
export function shootout(LiveMatch, input, { trace = false, tweak, attempts = Infinity } = {}) {
  const m = new LiveMatch(structuredClone(input), false);
  Object.assign(m, { period: 4, clock: 0, tick: 36000, started: true });
  m.openPeriod();
  tweak?.(m);
  const path = [];
  while (!m.done && m.so.round < attempts) {
    m.step();
    if (m.tick > 36000 + 60000) throw Error("Endless shootout");
    if (trace) {
      const p = m.so.by,
        g = m.teams[1 - p.i].goalie;
      path.push({
        tick: m.tick,
        attempt: m.so.round,
        step: m.so.step,
        shooter: [p.x, p.y, p.vx, p.vy],
        keeper: [g.x, g.y, g.vx, g.vy],
        puck: [m.puck.x, m.puck.y, m.puck.z],
        goal: m.so.goal,
      });
    }
  }
  const tries = m.events.filter((e) => e.type === "shootout");
  return { m, tries, path, score: m.teams.map((t) => t.score) };
}
export const tally = (tries) => {
  const n = (k) => tries.filter((e) => e.outcome === k).length;
  return { attempts: tries.length, goals: n("goal"), missed: n("missed"), saved: n("saved") };
};
export const rates = (t) => ({
  ...t,
  goalsPerAttempt: t.goals / t.attempts,
  missesPerAttempt: t.missed / t.attempts,
  savesPerOnNet: t.saved / (t.saved + t.goals),
});
export const merge = (rows) =>
  rows.reduce((a, b) => Object.fromEntries(Object.keys(b).map((k) => [k, (a[k] ?? 0) + b[k]])), {});
