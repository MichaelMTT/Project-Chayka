import { ageOf, tell } from "./core.mts";
import { trait } from "./form.mts";
import type { League, Player, Staff } from "./types.mts";

/**
 * Some players who stop go on as coaches or scouts. They take the place of people who would have joined
 * the free staff anyway, with the same post, rating and pay, so the staff of the league get neither better
 * nor worse. All of it is our own design.
 */
/** Seasons or age that make a career long enough. A new league has no seasons from before it began. */
export const PLAYED = 4,
  VETERAN = 30;
/** The most who start in one summer */
export const STARTS = 3;

/** A scout, or a coach of what they played. Nobody starts as a head coach. */
const suits = (p: Player, s: Staff) =>
  s.role === "Scout" || s.role === (p.position === "G" ? "Goalie coach" : "Assistant coach");

/** Who played last season and has stopped since. The more seasons on record, the likelier a second career. */
export function justStopped(l: League): Player[] {
  const busy = new Set(l.staff.map((s) => s.playerId));
  const order = (p: Player) => trait(`${l.config.seed} ${p.id}`, 140) * p.totals!.regular!.seasons;
  return Object.values(l.players)
    .filter((p) => {
      const t = p.status === "retired" ? p.totals?.regular : undefined;
      return (
        t &&
        t.last === l.season - 1 &&
        (t.seasons >= PLAYED || ageOf(l, p) >= VETERAN) &&
        !busy.has(p.id)
      );
    })
    .sort((a, b) => order(b) - order(a) || (a.id < b.id ? -1 : 1));
}
/** Runs at camp with the people who just joined the free staff, after the season has been filed. */
export function startStaffCareers(l: League, fresh: Staff[]) {
  const open = [...fresh],
    started: string[] = [];
  for (const p of justStopped(l)) {
    if (started.length === STARTS) break;
    const i = open.findIndex((s) => suits(p, s));
    if (i < 0) continue;
    const [s] = open.splice(i, 1);
    Object.assign(s, { name: p.name, playerId: p.id });
    started.push(`${p.name} (${s.role.toLowerCase()})`);
  }
  if (started.length)
    tell(
      l,
      "League",
      "Former players look for staff jobs",
      `${started.join(", ")}. You find them in the Front office, under Staff.`,
    );
}

/** The player a member of staff used to be */
export const playerOf = (l: League, s: Staff): Player | undefined =>
  s.playerId ? l.players[s.playerId] : undefined;
export const staffJob = (l: League, p: Player): Staff | undefined =>
  l.staff.find((s) => s.playerId === p.id);
/** The playing career in a few words, as far as the league has it on record */
export function playedText(p: Player): string {
  const t = p.totals?.regular;
  if (!t) return "Former player";
  const n = (v: number, one: string) => `${v} ${one}${v === 1 ? "" : "s"}`;
  return `On record as a player: ${n(t.seasons, "season")}, ${n(t.gp, "game")}, ${
    p.position === "G" ? n(t.w, "win") : n(t.g + t.a, "point")
  }`;
}

export const validSecondCareers = (l: League) => {
  const seen = new Set<string>();
  return l.staff.every((s) => {
    if (s?.playerId === undefined) return true;
    const ok =
      typeof s.playerId === "string" &&
      Object.hasOwn(l.players, s.playerId) &&
      l.players[s.playerId].status === "retired" &&
      !seen.has(s.playerId);
    seen.add(s.playerId);
    return ok;
  });
};
