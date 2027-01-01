import { unsignedRights } from "./unsignedRights.mts";
import { proTarget } from "./worldWatch.mts";
import { worldGrade } from "./worldGrade.mts";
import { ageOn } from "./core.mts";
import { hash } from "./affiliate.mts";
import { plain } from "./art.mts";
import { makeClass, makePlayer } from "./create.mts";
import { draftEvidence, formerNames } from "./draftEvidence.mts";
import { blockedFromPool, draftYear, eligibilityFor, rolling } from "./draftEligibility.mts";
import type { League } from "./types.mts";

// Isolate the youth intake from game, transaction and staff randomness. Keep
// the existing class distribution, but create it two seasons before its draft.
function intake(l: League, year: number) {
  const prefix = "cohort-" + year + "-";
  if (Object.keys(l.players).some((id) => id.startsWith(prefix))) return;
  const box: League = {
    ...l,
    serial: 0,
    rng: hash([l.config.seed, "youth", year].join("/")),
    players: {},
  };
  makeClass(box, year);
  for (const p of Object.values(box.players)) {
    p.id = prefix + hash("player/" + p.id).toString(36);
    l.players[p.id] = p;
  }
}
// Additive on entry to a v1.0.4 slot. No rewrites of saved birthdays,
// completed drafts, unsigned picks or existing observations.
export function openCohorts(l: League): League {
  if (l.level) return l;
  const existing = rolling(l);
  if (existing && (l.draft || !l.realCompetitions || !l.config.nhlRules)) return l;
  const next = { ...l, players: { ...l.players } };
  const current = draftYear(l);
  if (l.realCompetitions && l.config.nhlRules) {
    for (const item of draftEvidence) {
      // Existing rolling saves already processed earlier evidence. Do not restore removed players.
      if (existing && item.key !== "whl-daneault-2011") continue;
      if (item.year < current || (item.year === current && l.draft)) continue;
      const id = "person/" + item.key;
      if (
        Object.values(next.players).some(
          (p) =>
            p.worldOrigin?.id === id ||
            plain(p.name) === plain(item.name) ||
            (formerNames[item.key] && plain(p.name) === plain(formerNames[item.key])),
        )
      )
        continue;
      const box = { serial: next.serial, rng: hash([l.config.seed, id].join("/")) };
      // Synthetic development profile. No imported ranking or scouting grades.
      const grade = worldGrade(item.league, id, item.position, ageOn(item.birth, "2026-12-31"));
      if (!grade) continue;
      const player = makePlayer(box, item.position, grade.nhl, 18, item.year + "-09-15");
      if (next.players[player.id]) continue;
      next.serial = box.serial;
      Object.assign(player, {
        name: item.name,
        birth: item.birth,
        nation: item.nation,
        shoots: item.shoots,
        status: "pool",
        real: true,
        estimatedRating: true,
        abilities: [],
        worldOrigin: { id, league: item.league, team: item.team, date: "2026-12-31" },
      });
      next.players[player.id] = player;
      const row = item.league === "NCAA" ? item : undefined;
      // Keep dated listing visits in their own season until signing. Only
      // an unreviewed, verified, active follow can move to a new career target.
      if (row && next.worldWatch)
        next.worldWatch = next.worldWatch.map((w) => {
          if (
            w.career ||
            w.unavailable ||
            w.visits ||
            w.completed ||
            w.season !== 2026 ||
            w.season !== l.season ||
            w.position !== row.listedPosition ||
            (w.collegeModel && w.collegeModel.id !== id) ||
            w.league !== "local-d1" ||
            w.team !== String(row.school) ||
            w.name !== row.name ||
            w.id !== row.key + "/" + row.school + "/" + row.listedPosition ||
            w.birth !== item.birth
          )
            return w;
          return { ...w, ...proTarget(next, player), club: w.club, season: w.season };
        });
    }
  }
  if (existing) return next.serial === l.serial ? l : next;
  if (l.phase === "Free agency") intake(next, current);
  intake(next, current + 1);
  intake(next, current + 2);
  return next;
}
export function nextIntake(l: League) {
  if (rolling(l)) intake(l, l.season + 3);
  else makeClass(l, l.season);
}
// Never infer a July contract exception from being passed over. Hold the
// player's place until another draft, or release on confirmed age-out.
export function afterDraft(l: League) {
  const persistent = rolling(l);
  const next = draftYear(l);
  for (const p of Object.values(l.players)) {
    if (blockedFromPool(p)) continue;
    const state = eligibilityFor(l, p, next);
    if (persistent && state !== "ineligible") continue;
    if (p.real && state === "unknown") continue;
    p.status = "free";
    delete l.scouting.knowledge[p.id];
    if (l.scouting.views) delete l.scouting.views[p.id];
  }
  l.scouting.list = l.scouting.list.filter((id) => l.players[id]?.status === "pool");
}
export function carryReports(l: League) {
  const keep = (id: string) =>
    l.players[id]?.status === "pool" ||
    (l.players[id] && unsignedRights(l.players[id]) && !!l.scouting.views?.[id]);
  l.scouting.knowledge = Object.fromEntries(
    Object.entries(l.scouting.knowledge).filter(([id]) => keep(id)),
  );
  if (l.scouting.views)
    l.scouting.views = Object.fromEntries(
      Object.entries(l.scouting.views).filter(([id]) => keep(id)),
    );
  delete l.scouting.proSamples;
  if (!Object.keys(l.scouting.knowledge).length) delete l.scouting.views;
}
