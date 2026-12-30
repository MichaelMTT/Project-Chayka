import { validGM } from "./managers.mts";
import { ageOn, logMove, tell } from "./core.mts";
import { isLook, type Look } from "./look.mts";
import type { Area } from "./specialities.mts";
import type { League, Staff } from "./types.mts";

/**
 * The user as a person: the head coach of their club. They do the job a head coach does in the rules, with
 * the rating of whoever had it, so making one neither helps nor hurts. The past only decides whom they
 * teach better and worse, as for every other coach.
 */
export const pasts = {
  forward: {
    name: "Former forward",
    about: "You scored for a living. Better with forwards, weaker with defensemen.",
    strong: "forwards",
    weak: "defensemen",
  },
  defenseman: {
    name: "Former defenseman",
    about: "You blocked shots for a living. Better with defensemen, weaker with forwards.",
    strong: "defensemen",
    weak: "forwards",
  },
  junior: {
    name: "Junior coach",
    about: "You raised teenagers in the junior leagues. Weaker with players from 20.",
    strong: "teenagers",
    weak: "players from 20",
  },
  pro: {
    name: "Professional coach",
    about:
      "You worked behind professional benches. Better with players from 20, weaker with teenagers.",
    strong: "players from 20",
    weak: "teenagers",
  },
} as const satisfies Record<string, { name: string; about: string; strong: Area; weak: Area }>;
export type Past = keyof typeof pasts;
export type Coach = { name: string; birth: string; nation: string; past: Past; look: Look };

/** The id of the user's own post. There is one in a career at most. */
export const YOU = "you";
/** An empty post before this one, or a poor coach, still gives a rating a club would hire. */
const LEAST = 66;
export const youngest = 25,
  oldest = 75;

const real = (v: string) => {
  const t = Date.parse(v);
  return (
    /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(t) && new Date(t).toISOString().startsWith(v)
  );
};
export const ageAt = ageOn;
/** What stops this person from taking the job, or null */
export function coachProblem(c: Coach, date: string): string | null {
  if (!c.name.trim()) return "Give your coach a name.";
  if (c.name.length > 40) return "Use a name of up to 40 letters.";
  if (!real(c.birth)) return "Enter the date of birth.";
  const age = ageAt(c.birth, date);
  if (age < youngest || age > oldest) return `A coach is ${youngest} to ${oldest} years old.`;
  return null;
}
/** Takes the job, or changes the person who has it. */
export function beCoach(l: League, c: Coach): League {
  const no = coachProblem(c, l.date);
  if (no && !(l.coach && no.startsWith("A coach is"))) throw Error(no);
  const n = structuredClone(l),
    name = c.name.trim();
  n.coach = { ...structuredClone(c), name };
  const mine = n.staff.find((s) => s.id === YOU);
  if (mine) {
    mine.name = name;
    return n;
  }
  const before = n.staff.find((s) => s.clubId === n.user && s.role === "Head coach");
  n.staff.push({
    id: YOU,
    name,
    role: "Head coach",
    rating: Math.max(LEAST, before?.rating ?? 0),
    salary: before?.salary ?? 1_000_000,
    years: 5,
    clubId: n.user,
  });
  if (before) {
    before.clubId = null;
    before.years = 2;
    delete before.talks;
  }
  if (l.news.length) {
    logMove(n, "Staff", `${name} takes over as head coach`, n.user);
    tell(n, "Club", `${name} takes over`, "You are the head coach now.");
  }
  return n;
}
/** Whether this is the user */
export const isYou = (s: Pick<Staff, "id">) => s.id === YOU;

/** For a career read from a file */
export function validCoach(l: League): boolean {
  if (l.gm !== undefined && (!validGM(l.gm) || l.coach !== undefined)) return false;
  const posts = Array.isArray(l.staff) ? l.staff.filter((s) => s?.id === YOU) : [],
    c = l.coach;
  if (c === undefined) return !posts.length;
  return (
    !!c &&
    typeof c === "object" &&
    typeof c.name === "string" &&
    !!c.name.trim() &&
    c.name.length <= 40 &&
    typeof c.birth === "string" &&
    real(c.birth) &&
    typeof c.nation === "string" &&
    c.nation.length <= 3 &&
    Object.hasOwn(pasts, c.past) &&
    isLook(c.look) &&
    posts.length === 1 &&
    posts[0].clubId === l.user &&
    posts[0].role === "Head coach"
  );
}
