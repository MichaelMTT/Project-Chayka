import { netAngle, shotProbability } from "./stableMath.mts";
/** Rink geometry, penalties and shot quality. Pure functions with no match state. */
export type XY = { x: number; y: number };
export type Moving = XY & { vx: number; vy: number };

export function random(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
/** Math.sqrt is exact on every machine and much faster than Math.hypot. */
export const length = (x: number, y: number) => Math.sqrt(x * x + y * y);
export const gap = (a: XY, b: XY) => length(a.x - b.x, a.y - b.y);

/** Feet from centre ice. The boards are straight up to the corners, which have a 28 ft radius. */
const STRAIGHT_X = 72,
  STRAIGHT_Y = 14.5,
  RADIUS = 28;
/** Keeps something inside the boards. A bounce of 0 slides along them, 1 loses no speed. */
export function board(p: Moving, margin: number, bounce: number): boolean {
  const cx = clamp(p.x, -STRAIGHT_X, STRAIGHT_X),
    cy = clamp(p.y, -STRAIGHT_Y, STRAIGHT_Y);
  const dx = p.x - cx,
    dy = p.y - cy,
    d = length(dx, dy),
    max = RADIUS - margin;
  if (d <= max) return false;
  const nx = dx / d,
    ny = dy / d;
  p.x = cx + nx * max;
  p.y = cy + ny * max;
  const out = p.vx * nx + p.vy * ny;
  if (out > 0) {
    p.vx -= (1 + bounce) * out * nx;
    p.vy -= (1 + bounce) * out * ny;
  }
  return true;
}
/** Distance from p to the segment a-b, and how far along it the nearest point is (0 to 1). */
export function lane(p: XY, a: XY, b: XY): [distance: number, along: number] {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const u = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return [length(p.x - a.x - dx * u, p.y - a.y - dy * u), u];
}

// Penalties
export type Sentence = {
  player: string;
  infraction: string;
  minutes: number;
  /** Seconds left */
  left: number;
  /** false when both clubs lost a player for the same length and nobody plays short */
  short: boolean;
};
/** One club's penalties. Two at most make it short at once, and the rest wait their turn. */
export class Box {
  list: Sentence[] = [];
  /** Penalties that cost a skater now: at most two, and never two for one player at a time. */
  private get serving() {
    const out: Sentence[] = [];
    for (const p of this.list)
      if (p.short && out.length < 2 && !out.some((q) => q.player === p.player)) out.push(p);
    return out;
  }
  get short() {
    return this.list.length ? this.serving.length : 0;
  }
  has(player: string) {
    return this.list.some((p) => p.player === player);
  }
  add(p: Omit<Sentence, "left">) {
    this.list.push({ ...p, left: p.minutes * 60 });
  }
  /** Runs dt seconds of game time and returns the penalties that ended. */
  run(dt: number): Sentence[] {
    if (!this.list.length) return [];
    const serving = this.serving;
    for (const p of this.list) if (!p.short || serving.includes(p)) p.left -= dt;
    const over = this.list.filter((p) => p.left <= 1e-6);
    if (over.length) this.list = this.list.filter((p) => p.left > 1e-6);
    return over;
  }
  /** A goal by the club with more skaters ends the oldest running minor. A major is served in full. */
  goal(): Sentence | undefined {
    const p = this.serving.find((q) => q.minutes < 5);
    if (p) this.list.splice(this.list.indexOf(p), 1);
    return p;
  }
}
/** Skaters a club may have. Regular-season overtime is three a side and adds instead of removing. */
export const skaters = (own: number, foe: number, threeOnThree: boolean) =>
  threeOnThree ? Math.min(5, 3 + Math.max(0, foe - own)) : 5 - own;
/** Overtime with four a side: a penalty leaves three, and a second one gives the other club five. */
export const fourAside = (own: number, foe: number) =>
  Math.min(5, Math.max(3, 4 - own) + Math.max(0, foe - 1));

// Shots
export type ShotType = "Wrist shot" | "Snap shot" | "Slap shot" | "Backhand" | "One-timer" | "Tip";
export type Chance = {
  /** Feet from the middle of the goal, and degrees away from straight in front */
  distance: number;
  angle: number;
  type?: ShotType;
  rebound?: boolean;
  breakaway?: boolean;
  /** 0 free, 1 a defender is on the shooter */
  pressure?: number;
  /** Shooter's rating less the goalie's */
  edge?: number;
  /** Extra seen by the shooting club: power play, home ice */
  lift?: number;
};
const typeLift: Record<ShotType, number> = {
  "Wrist shot": 0,
  "Snap shot": 0.08,
  "Slap shot": 0.05,
  Backhand: -0.2,
  "One-timer": 0.5,
  Tip: 0.2,
};
/** Chance that an unblocked attempt scores. Assumed weights, tuned to league totals. */
export function goalChance(c: Chance) {
  const z =
    -1.73 -
    0.031 * c.distance -
    0.016 * Math.max(0, c.angle - 8) +
    (c.type ? typeLift[c.type] : 0) +
    (c.rebound ? 0.5 : 0) +
    (c.breakaway ? 0.65 : 0) -
    0.45 * (c.pressure ?? 0) +
    0.016 * (c.edge ?? 0) +
    (c.lift ?? 0);
  return shotProbability(z);
}
export function netView(p: XY, dir: number) {
  const dx = 89 - p.x * dir;
  return {
    distance: length(dx, p.y),
    angle: (netAngle(p.y, dx) * 180) / Math.PI,
  };
}
export type Plan = "normal" | "press" | "protect";
/** How a bench plays the score late in the third period. */
export function planFor(diff: number, remaining: number): Plan {
  if (diff < 0 && diff >= -3 && remaining <= 600) return "press";
  if (diff > 0 && diff <= 2 && remaining <= 360) return "protect";
  return "normal";
}
