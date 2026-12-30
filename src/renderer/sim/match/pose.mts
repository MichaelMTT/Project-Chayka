import type { Frame, MatchEvent } from "../engine/contract.mts";
import type { Body } from "./playback.mts";

/**
 * How a skater is drawn: the size, which way the body faces, and who is on the way to the bench.
 * It reads what the engine sent and never moves anyone.
 */

/** Width of a skater on the ice, in feet */
export const DISC = 3.8;
/** From this speed a skater going back turns around instead of skating backwards, in feet a second */
const BACKWARDS = 19;

export type Role = {
  goalie: boolean;
  /** On the puck */
  has: boolean;
  /** The own club has it */
  mine: boolean;
};
/** The angle a skater faces. Travel alone would turn a defender's back to the rush. */
export function facing(
  p: Pick<Body, "x" | "y" | "vx" | "vy">,
  puck: { x: number; y: number },
  role: Role,
): number {
  const look = Math.atan2(puck.y - p.y, puck.x - p.x);
  if (role.goalie) {
    // Square to the puck. With the puck behind the net he stays in front and looks over a shoulder.
    const out = p.x > 0 ? Math.PI : 0,
      turn = Math.atan2(Math.sin(look - out), Math.cos(look - out));
    return out + Math.max(-1.7, Math.min(1.7, turn));
  }
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 3) return look;
  const travel = Math.atan2(p.vy, p.vx);
  if (role.has) return travel;
  // Without the puck a club keeps its eyes on it and skates backwards, until it takes a sprint.
  const away = Math.cos(travel - look) < 0;
  return away && speed < (role.mine ? 8 : BACKWARDS) ? look : travel;
}
/** Turns towards an angle the short way, by no more than step */
export function turnTo(from: number, to: number, step: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-step, Math.min(step, d));
}

/**
 * Everyone on the way to the bench. The engine lists the home club, then the away club, each with its
 * goalie last, and after them whoever is leaving.
 */
export function leaving(
  frame: Pick<Frame, "onIce"> & { activeCount?: number },
  side: (id: string) => number,
  goalie: (id: string) => boolean,
): Set<string> {
  // An empty net and a penalty can leave five active skaters without a goalie
  // to mark the boundary. Prefer the engine's active prefix when available.
  const n = frame.activeCount;
  if (n !== undefined && Number.isInteger(n) && n >= 0 && n <= frame.onIce.length)
    return new Set(frame.onIce.slice(n));

  // Legacy frames only carry the ordered list of bodies.
  const out = new Set<string>();
  let now = 0,
    count = 0,
    closed = false;
  for (const id of frame.onIce) {
    const s = side(id);
    if (s > now) {
      now = s;
      count = 0;
      closed = false;
    }
    // A club has six on the ice at most, and nobody follows its goalie.
    if (s < now || closed || count === 6) out.add(id);
    else {
      count++;
      if (goalie(id)) closed = true;
    }
  }
  return out;
}

/** Tenths of a second a skater takes to appear at the bench, or to go */
const FADE = 5;
/** How much of a skater to show, 0 to 1: whole on the ice, less just after coming or before going. */
export function presence(frames: Pick<Frame, "t" | "onIce">[], i: number, id: string, u = 0) {
  const start = frames[i].t;
  let here = FADE,
    left = FADE;
  for (let k = 1; k <= FADE; k++) {
    const f = frames[i - k];
    // The game or the period opens with everyone in place.
    if (!f || start - f.t > 1 || f.t > start) break;
    if (!f.onIce.includes(id)) {
      here = k - 1 + u;
      break;
    }
  }
  for (let k = 1; k <= FADE; k++) {
    const f = frames[i + k];
    if (!f || f.t - start > 1) break;
    if (!f.onIce.includes(id)) {
      left = k - u;
      break;
    }
  }
  return Math.max(0.1, Math.min(1, here / FADE, left / FADE));
}
/** A word on the ice for a play that is hard to read from positions alone */
export function mark(e: MatchEvent): { text: string; x: number; y: number } | null {
  const at = e.to ?? { x: e.x, y: e.y };
  if (at.x === undefined || at.y === undefined) return null;
  const say = (text: string) => ({ text, x: at.x!, y: at.y! });
  if (e.type === "hit") return say("Hit");
  if (e.type === "stoppage") return say(e.text.replace(/\.$/, ""));
  if (e.type === "shot" || e.type === "shootout")
    return e.outcome === "saved"
      ? say("Save")
      : e.outcome === "blocked"
        ? say("Block")
        : e.outcome === "missed"
          ? say(/hits the post/.test(e.text) ? "Post" : "Wide")
          : null;
  return null;
}
