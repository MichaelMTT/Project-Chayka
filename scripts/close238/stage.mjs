// A quiet rink with one shooter and one keeper, for controlled shots.
import { LiveMatch } from "../../trials/sprint238/live.mts";
import { prepare } from "../../trials/sprint238/transport238.mts";
import { synthetic } from "../sprintSkills238.mts";
import { games } from "./play.mjs";
import { played } from "../../src/renderer/engine/curve.mts";

export function stage() {
  const seed = 9110001,
    { setup } = games(seed, 1).next().value;
  const m = new LiveMatch(prepare(setup, synthetic(setup, { seed, arm: "neutral" })), true);
  Object.assign(m, { phase: "play", tick: 500, clock: 10000 });
  // A usual keeper. Since keeper1 his broad rating counts, and before it changed nothing here.
  for (const t of m.teams)
    t.goalie.effective.goaltending = played({ goaltending: 88 }, "G").goaltending;
  for (const t of m.teams) for (const p of t.ice) Object.assign(p, { x: 0, y: 40, vx: 0, vy: 0 });
  return m;
}
/**
 * One shot at a standing keeper. Feet from the goal line and from the middle; `target` is the spot
 * in the net. The keeper stands on his angle at `depth`, moved by `off` feet. end: attacking club.
 */
export function shot(
  m,
  {
    out,
    side = 0,
    target,
    height,
    depth = 2.5,
    off = 0,
    screened = false,
    cover,
    misread = 0,
    end = 0,
    type = "Wrist shot",
    grades = {},
    old,
  },
) {
  const d = m.dir(end),
    g = m.teams[1 - end].goalie,
    read = g.r;
  m.labDelta = (p, k) => (p === g ? ((grades[k] ?? 50) - 50) / 25 : 0);
  if (old !== undefined) g.r = (k) => (k === "goaltending" ? old : read.call(g, k));
  Object.assign(g, { x: (89 - depth) * d, y: ((side * depth) / out + off) * d, vx: 0, vy: 0 });
  const from = { x: (89 - out) * d, y: side * d },
    to = { x: 89 * d, y: target * d };
  const a = {
    type,
    screened,
    cover,
    read: misread,
    seconds: Math.hypot(out, target - side) / 98,
    keeper: g,
    by: m.teams[end].ice[0],
    from,
    to,
    rise: height,
    start: 0,
    end: Math.max(1, Math.round(Math.hypot(out, target - side) / 9.8)),
  };
  const h = m.plane(a, g);
  delete g.r;
  if (old !== undefined && g.r !== read) g.r = read;
  return h;
}
/** Every mix of place, target, height, screen and keeper position, in a fixed order */
export function* cases() {
  for (const out of [8, 14, 20, 32, 48])
    for (const side of [-10, 0, 10])
      for (const off of [0, 1])
        for (const screened of [false, true])
          for (let i = -4; i <= 4; i++)
            for (const height of [0.2, 0.9, 1.8, 2.7, 3.6])
              yield { out, side, off, screened, target: i * 0.7, height };
}
