import { ageOf, clamp, clubOf, group, hit, overall, roll, tell, quality } from "./core.mts";
import { worth } from "./create.mts";
import { form, service, titles } from "./form.mts";
import type { League, Player } from "./types.mts";
import { rated } from "./scale.mts";

export type Reason = { label: string; by: number };
export const moraleOf = (p: Player) => Math.round(p.morale ?? 60);
export const moodText = (v: number) =>
  v >= 75 ? "Very happy" : v >= 60 ? "Happy" : v >= 45 ? "Content" : v >= 33 ? "Unhappy" : "Angry";

/** Things that are the same for a whole club, worked out once for everyone in it */
type Around = {
  place: number;
  played: number;
  coach: number;
  order: Map<string, number>;
  time: Map<string, number>;
  missed: number;
};
function around(l: League, clubId: string): Around {
  const pts = new Map(l.clubs.map((c) => [c.id, 0]));
  let played = 0;
  for (const g of l.schedule) {
    if (!g.result || g.series) continue;
    if (g.home === clubId || g.away === clubId) played++;
    const [h, a] = g.result.score;
    pts.set(h > a ? g.home : g.away, pts.get(h > a ? g.home : g.away)! + 2);
    if (g.result.finish !== "REG") {
      const lost = h > a ? g.away : g.home;
      pts.set(lost, pts.get(lost)! + 1);
    }
  }
  const mine = pts.get(clubId)!;
  const place = [...pts.values()].filter((v) => v > mine).length / Math.max(1, l.clubs.length - 1);
  const order = new Map<string, number>(),
    time = new Map<string, number>();
  const own = Object.values(l.players).filter(
    (p) => p.clubId === clubId && (p.status === "club" || p.status === "minors"),
  );
  for (const kind of ["C", "W", "D", "G"]) {
    const list = own.filter((p) => group(p.position) === kind);
    const rank = (into: Map<string, number>, value: (p: Player) => number) =>
      [...list].sort((a, b) => value(b) - value(a)).forEach((p, i) => into.set(p.id, i));
    rank(order, overall);
    rank(time, (p) => l.stats[p.id]?.toi ?? 0);
  }
  // Seasons in a row without a playoff place, from the final tables
  let missed = 0;
  for (const h of l.history) {
    const at = h.standings.findIndex((r) => r.clubId === clubId);
    if (at < l.config.playoffClubs) break;
    missed++;
  }
  return {
    place,
    played,
    coach: l.staff.find((s) => s.clubId === clubId && s.role === "Head coach")?.rating ?? 45,
    order,
    time,
    missed,
  };
}
const spots = { C: 4, W: 8, D: 6, G: 2 } as const;
const top = { C: 2, W: 4, D: 2, G: 1 } as const;
/** Why a player feels this way. The points, added to 58, are where morale is heading. */
export function moraleReasons(l: League, p: Player, a = p.clubId ? around(l, p.clubId) : null) {
  const out: Reason[] = [];
  const add = (label: string, by: number) =>
    void (Math.round(by) && out.push({ label, by: Math.round(by) }));
  if (!a || !p.clubId) return out;
  const kind = group(p.position),
    age = ageOf(l, p),
    club = clubOf(l, p.clubId);
  if (a.played >= 10)
    add(a.place < 0.5 ? "The club is winning" : "The club is losing", (0.5 - a.place) * 22);
  const should = a.order.get(p.id) ?? 0,
    does = a.time.get(p.id) ?? 0;
  if (p.status === "minors") {
    if (should < spots[kind]) add("Belongs in the NHL lineup, not with the affiliate", -22);
    else if (age >= 26) add("Stuck with the affiliate", -7);
  } else if (a.played >= 15 && !p.injury) {
    const share = (l.stats[p.id]?.gp ?? 0) / a.played;
    if (should < spots[kind] && share < 0.5 && kind !== "G") add("Hardly plays", -18);
    else if (should < top[kind] && does >= top[kind] * 2) add("Wants a bigger role", -14);
    else if (does < top[kind]) add("Has a big role", 6);
    else if (does < should - 1) add("Plays more than expected", 4);
  }
  if (p.contract && !p.contract.entry) {
    const fair = hit(p) / worth(quality(p), l.config);
    if (fair < 0.55 && quality(p) >= rated.good) add("Feels underpaid", -9);
    else if (fair > 1.15) add("Well paid", 4);
  }
  if (p.home === p.clubId) add("Plays for his home club", 7);
  if (service(p) >= 5) add("Settled with the club", 4);
  if (age >= 30 && !titles(l, p)) {
    if (a.missed >= 2) add("Wants a chance to win", -6 - Math.min(3, a.missed) * 2);
    else if (club.plan === "Contending") add("Has a chance to win", 5);
  }
  add(a.coach >= 60 ? "Likes the coaching" : "Doubts the coaching", (a.coach - 62) * 0.2);
  const shape = form(l, p);
  if (Math.abs(shape) > 0.8)
    add(shape > 0 ? "Having a strong season" : "Having a poor season", shape * 4);
  if ((l.talks[p.id]?.until ?? "") > l.date) add("Contract talks broke down", -8);
  return out;
}
/** Runs on the first of each month. Morale moves a third of the way to where the reasons point. */
export function monthlyMorale(l: League) {
  const clubs = new Map(l.clubs.map((c) => [c.id, around(l, c.id)]));
  for (const p of Object.values(l.players)) {
    if (p.status !== "club" && p.status !== "minors") continue;
    const reasons = moraleReasons(l, p, clubs.get(p.clubId!));
    const goal = clamp(58 + reasons.reduce((n, r) => n + r.by, 0), 5, 98);
    const now = p.morale ?? 60;
    p.morale = Math.round((now + (goal - now) * 0.34) * 10) / 10;
    if (p.request) {
      if (p.morale < 50) continue;
      delete p.request;
      if (p.clubId === l.user)
        tell(l, "Club", `${p.name} wants to stay`, "The trade request is withdrawn.", p.id);
    } else if (p.morale < 36 && quality(p) >= rated.regular && p.contract && roll(l) < 0.3) {
      const why = [...reasons].sort((a, b) => a.by - b.by)[0]?.label ?? "Unhappy with the club";
      p.request = { date: l.date, reason: why };
      if (p.clubId === l.user)
        tell(
          l,
          "Trade",
          `${p.name} asks for a trade`,
          `${why}. The player will not discuss a new contract while this stands, and clubs know they can offer less.`,
          p.id,
        );
      else if (quality(p) >= rated.star)
        tell(
          l,
          "Trade",
          `${p.name} asks ${clubOf(l, p.clubId).short} for a trade`,
          `${why}.`,
          p.id,
        );
    }
  }
}
/** A change of scene settles most complaints. */
export function newStart(p: Player) {
  p.morale = Math.max(62, p.morale ?? 60);
  delete p.request;
}
