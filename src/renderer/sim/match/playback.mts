import type { Batch, Frame, GameState, MatchEvent } from "../engine/contract.mts";

export const modes = [
  "Full match",
  "Comprehensive",
  "Extended",
  "Key",
  "Goals only",
  "Instant",
] as const;
export type Mode = (typeof modes)[number];
export const modeNames: Record<Mode, string> = {
  "Full match": "Full match",
  Comprehensive: "Comprehensive highlights",
  Extended: "Extended highlights",
  Key: "Key highlights",
  "Goals only": "Goals only",
  Instant: "Instant simulation",
};
export const speeds = [0.5, 1, 1.25, 1.5, 1.75, 2, 4, 8, 16] as const;
export function stepSpeed(speed: number, by: 1 | -1) {
  const i = speeds.findIndex((s) => s === speed);
  return speeds[Math.max(0, Math.min(speeds.length - 1, i + by))];
}
const least: Record<Mode, number> = {
  "Full match": 0,
  Comprehensive: 1,
  Extended: 2,
  Key: 3,
  "Goals only": 4,
  Instant: 9,
};
/** The engine rates each event. The interface only compares the rating with the chosen mode. */
export const inMode = (e: MatchEvent, mode: Mode) =>
  mode === "Goals only"
    ? e.type === "goal" || (e.type === "shootout" && e.outcome === "goal")
    : e.importance >= least[mode];
export const kinds = ["Goals", "Chances", "Penalties", "All of them"] as const;
export type Kind = (typeof kinds)[number];
/** The plays of a game worth going back to, in order */
export const moments = (events: MatchEvent[], kind: Kind, side?: string) =>
  events.filter((e) => {
    if (side && e.side !== side) return false;
    const goal = inMode(e, "Goals only"),
      penalty = e.type === "penalty";
    // A shot that went in is there as its goal.
    const chance =
      (e.type === "shot" && e.outcome !== "goal" && e.importance >= least.Extended) ||
      (e.type === "shootout" && e.outcome !== "goal");
    return kind === "Goals"
      ? goal
      : kind === "Penalties"
        ? penalty
        : kind === "Chances"
          ? goal || chance
          : goal || chance || penalty;
  });
/** One stretch of play worth showing, with its buildup and what came straight after */
export type Window = { from: number; to: number; events: MatchEvent[] };
const LEAD = 8,
  LONGEST = 14,
  JOIN = 4;
const tail = (e: MatchEvent) => (e.type === "goal" ? 5 : 3);
/** Starts where the engine says the play began. Engines that do not say get a fixed lead. */
export const opening = (e: MatchEvent) =>
  Math.max(0, e.t - Math.min(LONGEST, Math.max(5, e.from === undefined ? LEAD : e.t - e.from)));
/** Highlights as windows, in order. Two that nearly touch become one. */
export function windows(events: MatchEvent[], mode: Mode, after = -Infinity, limit = Infinity) {
  const out: Window[] = [];
  for (const e of events) {
    if (!inMode(e, mode)) continue;
    const from = opening(e),
      to = e.t + tail(e);
    if (to <= after) continue;
    const w = out.at(-1);
    if (w && from <= w.to + JOIN) {
      w.to = Math.max(w.to, to);
      w.from = Math.min(w.from, from);
      w.events.push(e);
    } else if (out.length === limit) break;
    else out.push({ from, to, events: [e] });
  }
  return out;
}

/** Everything the engine has sent so far, indexed by engine time. */
export class Tape {
  frames: Frame[] = [];
  events: MatchEvent[] = [];
  states: GameState[] = [];
  done = false;
  add(b: Batch) {
    for (const f of b.frames) this.frames.push(f);
    for (const e of b.events) this.events.push(e);
    for (const s of b.states) this.states.push(s);
    this.done ||= b.done;
  }
  /** Forgets everything after t, for when a coaching change makes the rest of the game a new one. */
  cut(t: number) {
    for (const list of [this.frames, this.events, this.states] as { t: number }[][])
      list.length = Tape.at(list, t) + 1;
    this.done = false;
  }
  get end() {
    return Math.max(this.frames.at(-1)?.t ?? 0, this.events.at(-1)?.t ?? 0);
  }
  /** Last item at or before t */
  static at<T extends { t: number }>(list: T[], t: number) {
    let lo = 0,
      hi = list.length - 1,
      found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].t <= t + 1e-9) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found;
  }
  state(t: number): GameState | undefined {
    return this.states[Math.max(0, Tape.at(this.states, t))];
  }
  eventsTo(t: number) {
    return this.events.slice(0, Tape.at(this.events, t) + 1);
  }
  /** The highlight on screen or the next one, or undefined when none has been simulated yet. */
  next(t: number, mode: Mode): Window | undefined {
    const near = Math.max(0, Tape.at(this.events, t - 6));
    return windows(near ? this.events.slice(near) : this.events, mode, t, 1)[0];
  }
}
export type Body = { id: string; x: number; y: number; vx: number; vy: number };
export type Shot = {
  frame: Frame;
  clock: number;
  bodies: Body[];
  puck: { x: number; y: number; z: number };
};
/** Hermite between two samples, using the engine's own velocities. */
export function curve(a: number, va: number, b: number, vb: number, u: number, dt: number) {
  const u2 = u * u,
    u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * a +
    (u3 - 2 * u2 + u) * dt * va +
    (3 * u2 - 2 * u3) * b +
    (u3 - u2) * dt * vb
  );
}
export function sample(frames: Frame[], t: number): Shot | undefined {
  const i = Tape.at(frames, t);
  const a = frames[Math.max(0, i)];
  if (!a) return;
  const b = frames[i + 1];
  const dt = b ? b.t - a.t : 0;
  // A gap means a stoppage the engine did not track. Hold instead of sliding across it.
  const u = b && i >= 0 && dt < 1 ? Math.min(1, Math.max(0, (t - a.t) / dt)) : 0;
  const bodies = a.onIce.map((id, k): Body => {
    const [x, y, vx, vy] = a.motion.subarray(k * 4, k * 4 + 4);
    let j = -1;
    if (u) j = b.onIce[k] === id ? k : b.onIce.indexOf(id);
    if (j < 0) return { id, x, y, vx, vy };
    const [X, Y, VX, VY] = b.motion.subarray(j * 4, j * 4 + 4);
    // A jump between samples is a reset, such as a period change.
    if (Math.hypot(X - x, Y - y) > 12) return { id, x, y, vx, vy };
    return {
      id,
      x: curve(x, vx, X, VX, u, dt),
      y: curve(y, vy, Y, VY, u, dt),
      vx: vx + (VX - vx) * u,
      vy: vy + (VY - vy) * u,
    };
  });
  const leap = u ? Math.hypot(b.puck.x - a.puck.x, b.puck.y - a.puck.y) : 0;
  const w = leap > 25 ? 0 : u;
  const mix = (p: number, q: number) => p + (q - p) * w;
  return {
    frame: a,
    clock: u && b.period === a.period ? a.clock + (b.clock - a.clock) * u : a.clock,
    bodies,
    puck: w
      ? { x: mix(a.puck.x, b.puck.x), y: mix(a.puck.y, b.puck.y), z: mix(a.puck.z, b.puck.z) }
      : a.puck,
  };
}

/** Count regulation and overtime goals through this event. A replay can have later goals on tape. */
export function goalNumber(events: readonly MatchEvent[], goal: MatchEvent) {
  if (goal.type !== "goal" || !goal.player || !goal.side) return 0;
  const ids = new Set<number>();
  for (const e of events) {
    if (e.type === "goal" && e.side === goal.side && e.player === goal.player) ids.add(e.id);
    if (e.id === goal.id) return ids.size;
  }
  return 0;
}
