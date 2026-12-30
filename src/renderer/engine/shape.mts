import type { Tactics } from "../sim/engine/contract.mts";
import { clamp, type Plan } from "./rules.mts";

/**
 * Where a club wants each skater. Everything is in the club's own frame: it attacks towards +x and
 * its right is +y, as the rink is drawn. Slots: 0 left wing, 1 centre, 2 right wing, 3 left defence, 4 right defence,
 * 5 extra attacker.
 */
export type Spot = [x: number, y: number];
export type Read = {
  /** Slot already closing on the carrier. */
  chaser?: number;
  second?: number;
  /** Either club has replaced its goalie with an extra attacker. */
  emptyNet?: boolean;
  /** Puck, in the club's frame */
  px: number;
  py: number;
  /** The side the play is on, 1 or -1. It changes once the puck is well across. */
  side: number;
  /** Where the play is: 1 attacking, 0 neutral and -1 defending. Kept while the puck is on a line. */
  zone: number;
  tactics: Tactics;
  plan: Plan;
  /** Skaters more than the other club */
  edge: number;
  count: number;
};

const powerPlays: Record<Tactics["powerPlay"], Spot[]> = {
  // By unit order: point, left flank, bumper, right flank, net front
  "1-3-1": [
    [38, 0],
    [62, 25],
    [68, 2],
    [62, -25],
    [83, 1],
    [76, -10],
  ],
  Umbrella: [
    [37, 0],
    [54, 26],
    [80, 6],
    [54, -26],
    [83, -5],
    [70, 0],
  ],
  Overload: [
    [38, 8],
    [60, 30],
    [70, 8],
    [84, 20],
    [83, -2],
    [48, -18],
  ],
};
const ppOrder = [1, 2, 3, 0, 4, 5];

export function attackSpot(slot: number, r: Read, inZone: boolean): Spot {
  const { px, py, tactics: t } = r,
    s = r.side;
  const back = slot === 3 || slot === 4,
    lane = [-25, 0, 25, -13, 13, 8][slot];
  if (inZone) {
    if (r.edge > 0 && r.count >= 4) return powerPlays[t.powerPlay][ppOrder[slot]];
    // On a shorthanded rush the defenders stay out of the zone. Keep a high
    // outlet for the puck carrier instead of setting up a full attack.
    if (r.edge < 0 && r.count <= 4) {
      if (back) return [12, lane];
      if (slot === 1) return [36, s * 16];
      return t.penaltyKill === "Aggressive" ? [62, -s * 14] : [38, -s * 18];
    }
    const strong = (slot === 0 || slot === 3 ? -1 : 1) === s;
    if (r.count <= 3) return slot === 1 ? [70, -s * 14] : back ? [44, s * 6] : [60, s * 20];
    if (back)
      return t.offence === "Point shots"
        ? [strong ? 40 : 36, strong ? s * 13 : -s * 9]
        : [strong ? 37 : 34, strong ? s * 21 : -s * 10];
    if (slot === 5) return [72, -s * 16];
    // Give the point a screen, a weak-side rebound option and a short board outlet.
    if (t.offence === "Point shots" && r.edge === 0) {
      if (slot === 1) return [82, s * 2];
      return strong ? [65, s * 25] : [76, -s * 10];
    }
    if (t.offence === "Overload")
      return (
        [
          [78, s * 26],
          [66, s * 14],
          [82, -s * 2],
        ] as Spot[]
      )[strong ? 0 : slot === 1 ? 1 : 2];
    if (t.offence === "Behind the net")
      return (
        [
          [93, s * 9],
          [68, -s * 6],
          [78, -s * 15],
        ] as Spot[]
      )[slot === 1 ? 1 : strong ? 0 : 2];
    if (t.offence === "Net-front")
      return (
        [
          [79, s * 9],
          [68, s * 10],
          [82, -s * 4],
        ] as Spot[]
      )[slot === 1 ? 1 : strong ? 0 : 2];
    return (
      [
        [79, s * 25],
        [66, -s * 5],
        [82, -s * 4],
      ] as Spot[]
    )[strong ? 0 : slot === 1 ? 1 : 2];
  }
  if (r.zone < 0) {
    // Breakout: wings on the boards, centre low in support, defenders as outlets.
    if (back) return [clamp(px - 4, -84, -30), slot === 3 ? -16 : 16];
    if (t.breakout === "Stretch pass" && slot !== 1)
      return slot === 0 ? [2, lane * 1.1] : [-40, lane * 1.3];
    if (t.breakout === "Up the boards") return slot === 1 ? [px + 18, py * 0.5] : [-40, lane * 1.4];
    if (t.breakout === "Reverse") return slot === 1 ? [px + 18, -s * 12] : [-32, lane * 1.15];
    return slot === 1 ? [clamp(px + 20, -60, -20), py * 0.25] : [-36, lane * 1.3];
  }
  // Neutral zone: fill lanes level with or ahead of the puck, but stay onside.
  if (back) return [px - 16, lane];
  if (t.entry === "Drop pass" && slot === 1) return [px - 14, py * 0.6];
  return [px + (slot === 1 ? 6 : 13), slot === 1 ? -s * 6 : lane];
}

export function defendSpot(place: number, r: Read): Spot {
  // An extra attacker defends as a winger.
  const slot = place === 5 ? 2 : place;
  const { px, py, tactics: t } = r,
    s = r.side;
  const back = slot === 3 || slot === 4,
    wing = slot === 0 || slot === 3 ? -1 : 1;
  if (r.zone < 0) {
    if (r.edge < 0) {
      // Slots 0, 1, 3 and 4 kill a penalty.
      const high = slot < 3;
      if (t.penaltyKill === "Diamond")
        return (
          [
            [-54, py * 0.3],
            [-68, -13],
            [-68, 13],
            [-68, -13],
            [-82, 0],
          ] as Spot[]
        )[slot === 0 ? 0 : slot === 1 ? 2 : slot];
      if (t.penaltyKill === "Wedge")
        return slot === 0
          ? [-52, py * 0.5]
          : (
              [
                [0, 0],
                [-70, 0],
                [-70, 0],
                [-81, -8],
                [-81, 8],
              ] as Spot[]
            )[slot];
      if (t.penaltyKill === "Aggressive" && high) return [px - 6, py * 0.8 + (slot === 0 ? -9 : 9)];
      return high ? [-60, (slot === 0 ? -10 : 10) + py * 0.2] : [-80, wing * 7 + py * 0.12];
    }
    const tight = t.coverage === "Collapse" || r.plan === "protect" ? 0.62 : 1;
    if (r.count <= 3) return slot === 1 ? [-70, py * 0.3] : back ? [-80, s * 3] : [-60, py * 0.5];
    // Somebody always has the net front and somebody the slot, whoever went at the puck.
    const near = s > 0 ? 4 : 3,
      far = 7 - near,
      weak = s > 0 ? 0 : 2;
    // At five on five both checkers have already been sent to the boards.
    // If both D go, the centre protects the crease. If the centre and weak
    // winger go, the other winger has to take the slot.
    const pair = r.count === 5 && r.edge === 0 && !r.emptyNet && r.second !== undefined;
    const net =
      r.chaser === far || (pair && r.second === far)
        ? r.second === near || r.chaser === near
          ? 1
          : near
        : far;
    const middle =
      net !== 1 && r.chaser !== 1 && r.second !== 1
        ? 1
        : pair && (r.chaser === weak || r.second === weak)
          ? 2 - weak
          : weak;
    if (slot === net) return [-83, -s * 2];
    if (slot === middle) return [-71, s * 4 * tight];
    if (back) return [clamp(px - 4, -88, -74), clamp(py * 0.75, -26, 26) * tight];
    if (slot === 1) return [-74, s * 9 * tight];
    return tight < 1 ? [-68, wing * 11] : [-58, wing * 15 + s * 5];
  }
  if (r.zone > 0) {
    // Only assign support after the engine has selected the actual pressure forwards.
    if (r.count === 5 && r.edge === 0 && r.chaser !== undefined && r.chaser < 3) {
      const system = r.plan === "press" ? "2-1-2" : t.forecheck;
      const left = r.chaser === 0 ? 1 : 0;
      if (r.second === undefined) {
        if (system === "1-2-2") return back ? [16, wing * 13] : [44, slot === left ? -20 : 20];
        if (system === "1-3-1") {
          if (back) return slot === 3 ? [22, 0] : [-6, 0];
          return [22, slot === left ? -21 : 21];
        }
        if (system === "1-1-3") {
          if (back) return [14, wing * 19];
          // The nearer wing supports the checker, the weak side fills the back line.
          const strong = s < 0 ? left : r.chaser === 2 ? 1 : 2;
          return slot === strong ? [42, s * 8] : [14, 0];
        }
      } else if (r.second < 3) {
        if (system === "2-1-2") return back ? [32, wing * 15] : [56, -s * 4];
        if (system === "2-3") return [px > 60 ? 38 : 20, back ? wing * 17 : 0];
      }
    }
    // Loose pucks, special teams and defensive pinches use the slot defaults.
    if (back) return t.forecheck === "2-3" ? [px > 60 ? 34 : 20, wing * 17] : [16, wing * 13];
    const deep: Record<Tactics["forecheck"], Spot[]> = {
      "1-2-2": [
        [44, -20],
        [66, s * 12],
        [44, 20],
      ],
      "2-1-2": [
        [70, s * 22],
        [48, s * 6],
        [66, -s * 14],
      ],
      "2-3": [
        [72, s * 22],
        [40, 0],
        [66, -s * 12],
      ],
      "1-1-3": [
        [24, -18],
        [48, s * 6],
        [24, 18],
      ],
      "1-3-1": [
        [36, -22],
        [38, 0],
        [36, 22],
      ],
    };
    return deep[r.plan === "press" ? "2-1-2" : t.forecheck][slot > 2 ? 1 : slot];
  }
  // Rotate around the first forward so a change of puck side never leaves an empty lane.
  const first = r.chaser;
  if (r.count === 5 && r.edge === 0 && first !== undefined && first < 3) {
    if (t.neutralZone === "1-3-1") {
      if (back) return slot === 3 ? [px - 18, py * 0.35] : [px - 31, py * 0.15];
      const left = first === 0 ? 1 : 0;
      return [px - 18, (slot === left ? -17 : 17) + py * 0.35];
    }
    if (t.neutralZone === "Left wing lock" && first !== 0) {
      if (slot === 0) return [px - 24, -22];
      if (back) return [px - 24, slot === 3 ? 0 : 22];
      return [px - 10, 8 + py * 0.25];
    }
  }
  // Neutral zone. Defenders keep a gap in front of the puck carrier.
  if (back) {
    const room = t.neutralZone === "Aggressive gap" ? 15 : r.plan === "protect" ? 32 : 24;
    return [clamp(px - room, -80, 10), wing * 11 + py * 0.2];
  }
  if (t.neutralZone === "Left wing lock" && slot === 0) return [clamp(px - 24, -70, 0), -22];
  if (t.neutralZone === "1-3-1") return [clamp(px - 14, -60, 6), [-24, 0, 24, 0, 0, 0][slot]];
  if (t.neutralZone === "Aggressive gap") return [px - 6, [-18, 2, 18, 0, 0, 0][slot] + py * 0.3];
  return [px - (slot === 1 ? 7 : 15), [-17, 0, 17, 0, 0, 0][slot] + py * 0.35];
}
/** How closely a defending place may follow a man: hardly at the net, more at the point. */
export const leash = (spot: Spot) => (spot[0] < -80 ? 0.45 : spot[0] < -66 ? 0.55 : 0.6);
/** Whom each slot marks in man coverage, as a slot of the other club. */
export const marks = [4, 1, 3, 2, 0, 1];
/** Behind and beside a faceoff dot, for everyone but the centre. */
export const drawSpot = (slot: number): Spot =>
  (
    [
      [-2, -17],
      [-2, 0],
      [-2, 17],
      [-17, -9],
      [-17, 9],
      [-11, 3],
    ] as Spot[]
  )[slot];
