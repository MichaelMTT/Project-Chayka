import { ageOf, clamp, group } from "./core.mts";
import { isYou, pasts } from "./coach.mts";
import { trait } from "./form.mts";
import type { League, Player, Staff, StaffRole } from "./types.mts";

/**
 * What everyone on a staff is better and worse at than their rating says. Both follow from the person
 * and the seed, so nothing is saved, and both are drawn alike from the same areas. For any player a
 * strength is therefore as likely as a weakness, and the league gains nothing. All of it is our own
 * design. Games use the plain rating.
 */
const coach = ["forwards", "defensemen", "teenagers", "players from 20"] as const;
const areas = {
  "Head coach": coach,
  "Assistant coach": coach,
  "Goalie coach": ["goalies under 23", "goalies from 23"],
  Scout: ["forwards", "defensemen", "goalies"],
  Trainer: ["recovery", "older players", "injury estimates"],
} as const satisfies Record<StaffRole, readonly string[]>;
export type Area = (typeof areas)[StaffRole][number];
export const areasOf = (role: StaffRole): readonly Area[] => areas[role];

/** Rating points a strength adds and a weakness takes away */
export const EDGE = 8;
/** Whoever stands in while a post is empty. They have no speciality. */
export const STAND_IN = 45;

export type Special = { strong: Area; weak: Area };
export function specialOf(l: League, s: Staff): Special {
  if (isYou(s) && l.coach) return pasts[l.coach.past];
  const list = areasOf(s.role),
    key = `${l.config.seed} ${s.id}`;
  const strong = Math.floor(trait(key, 120) * list.length);
  const weak = (strong + 1 + Math.floor(trait(key, 121) * (list.length - 1))) % list.length;
  return { strong: list[strong], weak: list[weak] };
}
/** How good someone is at a task, with the areas it belongs to */
export function skillOf(l: League, s: Staff, on: readonly Area[]): number {
  const { strong, weak } = specialOf(l, s);
  const by = Number(on.includes(strong)) - Number(on.includes(weak));
  return clamp(s.rating + by * EDGE, 0, 100);
}
/** The same for whoever has a post at a club */
export function skillAt(
  l: League,
  clubId: string | null,
  role: StaffRole,
  on: readonly Area[],
): number {
  const s = l.staff.find((x) => x.clubId === clubId && x.role === role);
  return s ? skillOf(l, s, on) : STAND_IN;
}

/** The areas of teaching one player */
export function lessons(p: Player, age: number): Area[] {
  const kind = group(p.position);
  if (kind === "G") return [age < 23 ? "goalies under 23" : "goalies from 23"];
  return [kind === "D" ? "defensemen" : "forwards", age < 20 ? "teenagers" : "players from 20"];
}
/** The area of judging one player */
export const viewing = (p: Player): Area => {
  const kind = group(p.position);
  return kind === "G" ? "goalies" : kind === "D" ? "defensemen" : "forwards";
};
/** How well a club's scouts judge each kind of player on average, or `none` without scouts */
export function sight(l: League, clubId: string, none: number): (p: Player) => number {
  const scouts = l.staff.filter((s) => s.clubId === clubId && s.role === "Scout");
  const known = new Map<Area, number>();
  return (p) => {
    if (!scouts.length) return none;
    const on = viewing(p);
    if (!known.has(on))
      known.set(on, scouts.reduce((n, s) => n + skillOf(l, s, [on]), 0) / scouts.length);
    return known.get(on)!;
  };
}

/** What a person is worth to the user's club, in rating points for each task */
export type Worth = {
  rating: number;
  /** Teaching, on average over the user's players who still learn from this person */
  teach: number;
  recovery: number;
  ageing: number;
  /** Players the teaching was measured on */
  players: number;
};
/** Last age counted as learning, the last one at which a potential is judged every year */
const LEARNS = 24;
export function worthOf(l: League, s: Staff): Worth {
  const { rating, role } = s,
    goalies = role === "Goalie coach",
    teaches = goalies || role === "Head coach" || role === "Assistant coach";
  const learners = teaches
    ? Object.values(l.players).filter(
        (p) =>
          p.clubId === l.user &&
          (p.status === "club" || p.status === "minors") &&
          (p.position === "G") === goalies &&
          ageOf(l, p) <= LEARNS,
      )
    : [];
  return {
    rating,
    teach: learners.length
      ? learners.reduce((n, p) => n + skillOf(l, s, lessons(p, ageOf(l, p))), 0) / learners.length
      : rating,
    recovery: role === "Trainer" ? skillOf(l, s, ["recovery"]) : rating,
    ageing: role === "Trainer" ? skillOf(l, s, ["older players"]) : rating,
    players: learners.length,
  };
}
/** Someone who is equally good at everything, such as a stand-in */
export const plain = (rating: number): Worth => ({
  rating,
  teach: rating,
  recovery: rating,
  ageing: rating,
  players: 0,
});
/** "Better with forwards, weaker with teenagers", for the pages */
export function specialText(l: League, s: Staff): string {
  const { strong, weak } = specialOf(l, s),
    by = s.role === "Trainer" ? "at" : s.role === "Scout" ? "on" : "with";
  const say = (a: Area) => (a === "older players" ? "slowing the decline of older players" : a);
  return `Better ${by} ${say(strong)}, weaker ${by} ${say(weak)}`;
}
