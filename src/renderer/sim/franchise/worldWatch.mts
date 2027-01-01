import { campusSummary } from "./collegeSeason.mts";
import { skillOf, viewing } from "./specialities.mts";
import { unsignedRights } from "./unsignedRights.mts";
import { eligibility } from "./worldEligibility.mts";
import { plain } from "./art.mts";
import { worldGrade } from "./worldGrade.mts";
import { ageOn, tell } from "./core.mts";
import type { League, Player, Staff } from "./types.mts";
import type { Listed, Entry } from "./hockeyWorld.mts";

export type Follow = {
  id: string;
  name: string;
  birth: string;
  position: string;
  league: string;
  team: string;
  club: string;
  season: number;
  career: boolean;
  collegeModel?: { id: string; role: "regular" | "first round" };
};
export type Watch = Follow & {
  scout?: string;
  visits?: number;
  last?: string;
  author?: string;
  summary?: string;
  completed?: string;
  unavailable?: true;
  collegePlayer?: string;
};
export function validWatch(list: unknown): list is Watch[] {
  if (!Array.isArray(list) || list.length > 1000) return false;
  return list.every(
    (w) =>
      w &&
      ["id", "name", "birth", "position", "league", "team", "club"].every(
        (k) => typeof w[k] === "string" && w[k].length <= 200,
      ) &&
      typeof w.career === "boolean" &&
      Number.isSafeInteger(w.season) &&
      (!w.scout || typeof w.scout === "string") &&
      (w.unavailable === undefined ||
        (w.unavailable === true && !w.career && w.scout === undefined)) &&
      (w.collegeModel === undefined ||
        (typeof w.collegeModel?.id === "string" &&
          w.collegeModel.id.length <= 200 &&
          ["regular", "first round"].includes(w.collegeModel.role))) &&
      (w.collegePlayer === undefined ||
        (w.unavailable === true &&
          w.league === "local-d1" &&
          typeof w.collegePlayer === "string" &&
          w.collegePlayer.length > 0 &&
          w.collegePlayer.length <= 200)) &&
      [w.author, w.completed, w.last, w.summary].every(
        (v) => v === undefined || typeof v === "string",
      ) &&
      (w.visits === undefined || (Number.isInteger(w.visits) && w.visits >= 0 && w.visits <= 3)),
  );
}
export function listingTarget(l: League, e: Entry, r: Listed): Follow {
  if (
    r.p ||
    e.kind !== "local" ||
    !e.field ||
    e.trimmed ||
    eligibility(e.name, r.birth, l.season).hold ||
    !e.field.clubs.some(
      (c) =>
        c.id === r.team &&
        c.players.some((p) => p.id === r.id && p.name === r.name && p.birth === r.birth),
    )
  )
    throw Error("No active local player listing.");
  return {
    id: r.id,
    league: e.id,
    team: r.team,
    club: l.user,
    name: r.name,
    birth: r.birth,
    position: r.position,
    season: l.season,
    career: false,
  };
}
export function proTarget(l: League, p: Player): Follow {
  return {
    id: p.id,
    league: p.status === "minors" || p.status === "affiliate" ? "affiliate" : "main",
    team: p.clubId ?? p.ahlDeal?.clubId ?? "",
    club: l.user,
    name: p.name,
    birth: p.birth,
    position: p.position,
    season: l.season,
    career: true,
  };
}
// A returning depth player has a new season of games to observe. A past
// report must not reveal the new sample or block a new assignment.
const identity = (w: Follow) =>
  JSON.stringify([
    w.club,
    w.career,
    w.id,
    w.birth,
    plain(w.name),
    !w.career && w.id.startsWith("depth/") ? w.season : null,
  ]);
export const findWatch = (l: League, t: Follow) =>
  l.worldWatch?.find((w) => identity(w) === identity(t));
export const activeWatch = (l: League, t: Watch) =>
  !t.unavailable &&
  t.club === l.user &&
  (t.career
    ? !!l.players[t.id] && identity(proTarget(l, l.players[t.id])) === identity(t)
    : t.season === l.season &&
      (t.league === "local-d1" ||
        t.league === "local-d3" ||
        !l.database ||
        l.database[t.league] === "full"));
export const scoutsFor = (l: League) =>
  l.staff.filter(
    (s) =>
      s.role === "Scout" &&
      s.clubId === l.user &&
      !Object.hasOwn(l.scouting.assigned, s.id) &&
      l.scouting.secondOpinionScout?.scoutId !== s.id,
  );
export function updateWatch(
  l: League,
  t: Follow,
  action: "add" | "remove" | "assign" | "stop",
  scout?: string,
): League {
  const prior = findWatch(l, t);
  const rest = (l.worldWatch ?? []).filter((w) => w !== prior);
  if (action === "remove") return { ...l, worldWatch: rest };
  if (prior?.unavailable) throw Error("This player listing is archived.");
  if (!activeWatch(l, t)) throw Error("Choose an active player in a full league.");
  if (rest.length >= 1000) throw Error("Remove a player from the watchlist first.");
  if (action === "assign" && !scoutsFor(l).some((s) => s.id === scout))
    throw Error("Choose an available scout.");
  if (action === "assign" && rest.some((w) => w.scout === scout && activeWatch(l, w)))
    throw Error("That scout has a player under review.");
  const next: Watch =
    action === "assign" ? { ...t, scout, visits: 0 } : action === "stop" ? { ...t } : (prior ?? t);
  return { ...l, worldWatch: [...rest, next] };
}
// One of the scout's four daily visits. No extra ratings, development or player records.
/** A one-time dispatch, so canceling a review never silently starts it again. */
export function planWatchRound(l: League) {
  const queue = (l.worldWatch ?? []).filter((w) => activeWatch(l, w) && !w.completed && !w.scout);
  const staff = scoutsFor(l).filter(
    (s) => !l.worldWatch?.some((w) => w.scout === s.id && activeWatch(l, w)),
  );
  const plan: { target: Watch; scout: Staff }[] = [];
  for (const target of queue) {
    if (!staff.length) break;
    const p = target.career ? l.players[target.id] : null;
    const area = p
      ? viewing(p)
      : target.position === "G"
        ? "goalies"
        : target.position.endsWith("D")
          ? "defensemen"
          : "forwards";
    staff.sort((a, b) => skillOf(l, b, [area]) - skillOf(l, a, [area]) || a.id.localeCompare(b.id));
    plan.push({ target, scout: staff.shift()! });
  }
  return plan;
}
export function assignWatchRound(l: League) {
  return planWatchRound(l).reduce(
    (next, { target, scout }) => updateWatch(next, target, "assign", scout.id),
    l,
  );
}
export function visitWorld(l: League, s: Staff, observe?: (p: Player, s: Staff) => void) {
  if (!l.worldWatch?.length || !scoutsFor(l).some((a) => a.id === s.id)) return false;
  const w = l.worldWatch.find((r) => r.scout === s.id && activeWatch(l, r) && !r.completed);
  if (!w || w.last === l.date) return false;
  if (w.career && (l.players[w.id]?.status === "pool" || unsignedRights(l.players[w.id])))
    observe?.(l.players[w.id], s);
  const next = { ...w, visits: (w.visits ?? 0) + 1, last: l.date, author: s.name };
  if (next.visits >= 3) {
    next.completed = l.date;
    delete next.scout;
    if (!w.career && w.league === "local-d1" && w.collegeModel && w.birth) {
      // Freeze the range the club earned on visit three. No career ratings are read.
      const estimate = worldGrade(
        "NCAA",
        w.collegeModel.id,
        w.position,
        ageOn(w.birth, "2026-12-31"),
        undefined,
        w.collegeModel.role,
      );
      if (estimate) next.summary = "Projected NHL OVR " + estimate.range;
    }
    if (w.career) {
      const p = l.players[w.id],
        line = (p.status === "minors" || p.status === "affiliate" ? l.affiliate.stats : l.stats)[
          w.id
        ];
      next.summary =
        campusSummary(l, p) ??
        (line?.gp
          ? line.gp +
            " GP · " +
            (p.position === "G"
              ? line.sa
                ? ((line.sa - line.ga) / line.sa).toFixed(3) + " SV%"
                : "No shots faced"
              : line.g + line.a + " points · " + (line.toi / 60 / line.gp).toFixed(1) + " min/game")
          : "No current regular-season line at this level.");
    }
    tell(
      l,
      "Scouting",
      w.name + " · Review complete",
      s.name +
        " completed three scouting visits. Open Scouting & Draft → Watchlist to review the evidence.",
      w.career ? w.id : undefined,
    );
  }
  l.worldWatch = l.worldWatch.map((r) => (r === w ? next : r));
  return true;
}
