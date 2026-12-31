import { ageOf } from "./core.mts";
import { hash } from "./affiliate.mts";
import type { League, Player } from "./types.mts";
import type { WorldLeague } from "./worldClubs.mts";

// Generated background competition. No links to a local roster or its simulated players.
export const alpine: WorldLeague = {
  id: "alpine-pro",
  name: "Alpine Pro League",
  about: "Fictional European professional league",
  games: 42,
  nations: [],
  clubs: [
    "Alpenbruck HC",
    "Bergtal Falcons",
    "Eisgarten HC",
    "Felsburg Foxes",
    "Hochwald Bears",
    "Nordsee Lynx",
    "Rosenfels HC",
    "Talheim Wolves",
  ],
};
export type Placement = { version: 1; season: number; team: string };
export function offerAbroad(l: League, p: Player) {
  if (
    l.realCompetitions ||
    l.players[p.id] !== p ||
    p.status !== "rights" ||
    p.clubId !== l.user ||
    !p.drafted ||
    p.firstDeal ||
    p.contract ||
    p.abroad ||
    p.career.length ||
    p.minors?.length ||
    ageOf(l, p) < 18 ||
    ageOf(l, p) > 20 ||
    l.phase !== "Training camp" ||
    l.date < l.season + "-09-20" ||
    l.date >= l.season + "-10-07" ||
    (l.world?.season === l.season && l.world.stats[p.id])
  )
    return;
  return alpine.clubs[
    hash(["abroad", l.config.seed, l.season, p.id].join("/")) % alpine.clubs.length
  ];
}
export function placeAbroad(l: League, id: string, expected: string) {
  const p = l.players[id];
  if (!p || !expected || offerAbroad(l, p) !== expected)
    throw Error("That overseas offer is no longer available.");
  const n = structuredClone(l);
  n.players[id].abroad = { version: 1, season: l.season, team: expected };
  return n;
}
export function validPlacement(l: League, p: Player) {
  const a = p.abroad;
  if (a === undefined) return true;
  const s = l.world?.season === l.season ? l.world.stats[p.id] : undefined;
  return (
    !!a &&
    a.version === 1 &&
    a.season === l.season &&
    alpine.clubs.includes(a.team) &&
    !!p.drafted &&
    !p.firstDeal &&
    !p.contract &&
    !l.stats[p.id]?.gp &&
    !l.affiliate.stats[p.id]?.gp &&
    !p.career?.length &&
    !p.minors?.length &&
    ((p.status === "rights" && l.clubs.some((c) => c.id === p.clubId)) ||
      (p.status === "free" && p.clubId === null)) &&
    (!s || s.team === a.team)
  );
}
