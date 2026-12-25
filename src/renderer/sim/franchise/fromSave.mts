import type { League as SaveLeague, Player as SavePlayer } from "../../types.ts";
import { clubNamed, divisionNames, nameParts } from "../../models/nhlClubs.mts";
import type { Ability, AbilityKey, Position } from "../engine/contract.mts";
import { ageOn, clamp, group, overallAs } from "./core.mts";
import type { RosterFile } from "./importer.mts";
import { importReport, type ImportReport, type Outcome } from "./importReport.mts";
import { nearClub } from "./towns.mts";
import type { Ratings } from "./types.mts";
import { imported } from "./scale.mts";
import { ratingFor } from "../../engine/curve.mts";

/**
 * Turns an open NHL 27 save into a roster file. Nothing here changes the save, and the result stays
 * on this computer. The rating and potential scales are Project Chayka's own.
 */

/** Puts an overall of NHL 27 on the scale the match engine, salaries and trades are balanced for. */
export const toScale = (overall: number, goalie: boolean) => {
  const { from, to, up, down } = goalie ? imported.goalie : imported.skater;
  const off = overall - from;
  return clamp(Math.round(ratingFor(to + off * (off > 0 ? up : down))), 30, 99);
};
/** What a player with each potential label becomes, on the save's scale */
const ceilings: Record<string, number> = {
  Franchise: 94,
  Elite: 90,
  "Top 6 F": 86,
  "Top 4 D": 86,
  Starter: 86,
  "Top 9 F": 82,
  "Top 6 D": 82,
  "Fringe starter": 82,
  "Bottom 6 F": 79,
  "7th D": 79,
  Backup: 79,
  "Top 6 AHL F": 75,
  "Top 2 AHL D": 75,
  "AHL starter": 75,
};
const parts: Record<Exclude<keyof Ratings, "goaltending">, string[]> = {
  skating: ["Speed", "Acceleration", "Agility", "Balance"],
  shooting: [
    "Wrist shot accuracy",
    "Wrist shot power",
    "Slap shot accuracy",
    "Slap shot power",
    "Offensive awareness",
  ],
  passing: ["Passing", "Poise"],
  puck: ["Puck control", "Deking", "Hand eye"],
  defence: ["Defensive awareness", "Stick checking", "Shot blocking"],
  physical: ["Strength", "Body checking", "Aggressiveness"],
  faceoffs: ["Faceoffs"],
};
/** The save's attributes in Project Chayka's groups, moved together until they give the wanted overall. */
export function ratingsFrom(p: SavePlayer, target: number): Partial<Ratings> {
  if (p.position === "G") return { goaltending: target };
  const at = p.bio.attributes;
  const raw = Object.fromEntries(
    Object.entries(parts).map(([k, names]) => {
      const known = names.map((n) => at[n]).filter(Number.isFinite);
      return [k, known.length ? known.reduce((a, b) => a + b, 0) / known.length : p.bio.overall];
    }),
  ) as Record<keyof Ratings, number>;
  const moved = (by: number) =>
    Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [k, clamp(Math.round(v + by), 5, 99)]),
    ) as Ratings;
  let by = target - overallAs({ ...raw, goaltending: 0 }, p.position as Position);
  for (let i = 0; i < 40; i++) {
    const off = target - overallAs({ ...moved(by), goaltending: 0 }, p.position as Position);
    if (!off) break;
    by += off / 2;
  }
  return moved(by);
}
/** The save's ability numbers and the closest ability in Project Chayka. Two that match keep the better one. */
const gifts: Record<number, AbilityKey> = {
  0: "burst",
  1: "edges",
  2: "burst",
  3: "cannon",
  4: "release",
  5: "cannon",
  6: "release",
  7: "hands",
  8: "tape",
  9: "tape",
  11: "hands",
  12: "power",
  13: "power",
  15: "net",
  16: "draws",
  17: "leader",
  18: "hitter",
  19: "hitter",
  21: "hitter",
  22: "stick",
  23: "stick",
  24: "power",
  25: "block",
  26: "cross",
  27: "smother",
  28: "reflex",
  29: "reflex",
  30: "smother",
};
function abilitiesFrom(p: SavePlayer): Ability[] {
  const best = new Map<AbilityKey, Ability["tier"]>();
  for (const a of p.file?.abilities ?? []) {
    const key = gifts[a.id],
      tier = clamp(a.tier, 1, 3) as Ability["tier"];
    if (key && a.tier > 0 && tier > (best.get(key) ?? 0)) best.set(key, tier);
  }
  return [...best].slice(0, 3).map(([key, tier]) => ({ key, tier }));
}
/** The save stores a code for each contract year and the size of a modified list, never the clubs. */
export function clauseFrom(p: SavePlayer): RosterFile["players"][number]["clause"] {
  const size = p.file?.clauseTeams?.[0];
  switch (p.file?.clauses?.[0]) {
    case 1:
      return { kind: "M-NTC", size };
    case 2:
      return { kind: "M-NTC", size, noMove: true };
    case 3:
      return { kind: "NTC" };
    case 4:
      return { kind: "NMC" };
  }
}
const nations: Record<string, string> = {
  Canada: "CAN",
  "United States": "USA",
  Sweden: "SWE",
  Finland: "FIN",
  Russia: "RUS",
  Czechia: "CZE",
  Germany: "GER",
  Slovakia: "SVK",
  Switzerland: "SUI",
  Norway: "NOR",
  Latvia: "LAT",
  Denmark: "DEN",
  Belarus: "BLR",
  Austria: "AUT",
  Ukraine: "UKR",
  France: "FRA",
  Slovenia: "SLO",
  "Great Britain": "GBR",
};
const positions = ["C", "LW", "RW", "LD", "RD", "G"];

/** Gives every player of the save one outcome: how he is brought over, or why he is left out. */
function sortPlayers(d: SaveLeague) {
  const league = new Set(d.overview.season.records.map((r) => r.team));
  const outcomes = new Map<SavePlayer, Outcome>();
  const outcomeOf = (p: SavePlayer): Outcome => {
    if (!positions.includes(p.position)) return "position";
    if (!p.bio.overall) return "overall";
    if (!league.has(p.owner)) return p.statusCode === 255 ? "unsigned" : "freeStatus";
    if (p.statusCode === 1) return "rights";
    if (p.statusCode !== 0) return "clubStatus";
    return p.salary > 0 && p.term > 0 ? "signed" : "contract";
  };
  for (const p of d.players) outcomes.set(p, outcomeOf(p));
  const as = (o: Outcome) => d.players.filter((p) => outcomes.get(p) === o);
  // The best unsigned adults. The save lists over a thousand who would never play.
  const free = as("unsigned").sort(
    (a, b) => b.bio.overall! - a.bio.overall! || a.playerId - b.playerId,
  );
  const unsigned = ["C", "W", "D", "G"].flatMap((g) =>
    free
      .filter((p) => group(p.position as Position) === g)
      .slice(0, { C: 30, W: 40, D: 40, G: 16 }[g as "C"]),
  );
  const kept = new Set(unsigned);
  for (const p of free) if (!kept.has(p)) outcomes.set(p, "limit");
  return { signed: as("signed"), rights: as("rights"), unsigned, outcomes };
}
/** Says what rosterFromSave does with each player of the save. */
export function reportFromSave(d: SaveLeague): ImportReport {
  const { outcomes } = sortPlayers(d);
  return importReport(
    d.players.map((p) => ({
      name: p.name,
      position: p.position,
      club: p.owner >= 0 ? d.teams[p.owner] : undefined,
      birth: p.bio.birth ?? undefined,
      status: p.statusCode,
      outcome: outcomes.get(p)!,
    })),
  );
}

export function rosterFromSave(d: SaveLeague): RosterFile {
  const ids = d.overview.season.records.map((r) => r.team);
  const clubs = ids
    .map((id) => ({ id, club: clubNamed(d.teams[id]), name: d.teams[id] ?? "" }))
    // Four divisions in a row, the order a league is built in
    .sort(
      (a, b) => (a.club?.division ?? 4) - (b.club?.division ?? 4) || a.name.localeCompare(b.name),
    );
  if (clubs.length !== 32 || clubs.some((c) => !c.club))
    throw Error("Only saves with the 32 NHL clubs can be brought over so far.");
  const day = d.overview.simulationDate ?? `${d.overview.year ?? 2026}-10-01`;
  const chosen = sortPlayers(d);
  const homes = new Map(clubs.map((c) => [c.club!.abbreviation, String(c.id)]));
  const make = (p: SavePlayer) => {
    const goalie = p.position === "G",
      overall = p.bio.overall!,
      target = toScale(overall, goalie);
    // From 27 the save's label no longer matches what the game shows.
    const old = !!p.bio.birth && ageOn(p.bio.birth, day) >= 27;
    const top = old ? overall : Math.max(overall, ceilings[p.bio.potential ?? ""] ?? 72);
    return {
      name: p.name,
      position: p.position as Position,
      number: p.bio.number && p.bio.number > 0 && p.bio.number < 100 ? p.bio.number : undefined,
      shoots: p.bio.hand?.startsWith("R") ? ("R" as const) : ("L" as const),
      birth: p.bio.birth ?? undefined,
      nation: nations[p.bio.nationality ?? ""],
      potential: Math.max(target, toScale(top, goalie)),
      ratings: ratingsFrom(p, target),
      home: homes.get(nearClub(p.city, p.bio.nationality) ?? ""),
      abilities: abilitiesFrom(p),
    };
  };
  const signed = chosen.signed.map((p) => ({
    ...make(p),
    club: String(p.owner),
    salary: p.salary,
    years: clamp(p.term, 1, 8),
    minors: p.team !== p.owner,
    clause: clauseFrom(p),
  }));
  const rights = chosen.rights.map((p) => {
    const pick = /(\d{4}) · Round (\d+) · Pick (\d+)/.exec(p.bio.draft ?? "");
    return {
      ...make(p),
      club: String(p.owner),
      rights: {
        year: pick ? +pick[1] : +day.slice(0, 4),
        round: pick ? +pick[2] : 7,
        overall: pick ? +pick[3] : 224,
      },
    };
  });
  return {
    format: "blue-line-roster",
    version: 2,
    name: "My NHL 27 franchise",
    clubs: clubs.map(({ id, club, name }) => ({
      id: String(id),
      city: nameParts(name).place,
      nickname: club!.nickname,
      short: club!.abbreviation,
      field: club!.field,
      trim: club!.trim,
      division: divisionNames[club!.division],
    })),
    players: [...signed, ...rights, ...chosen.unsigned.map(make)],
  };
}

/** What the franchise page picks up after the switch from a save */
export type Handover = {
  file: RosterFile;
  report?: ImportReport;
  user: string | null;
  config: { name: string; cap?: number; floor?: number; minimum?: number; startYear?: number };
};
export const handoverKey = "blue-line-from-save";
export function handover(d: SaveLeague): Handover {
  const { cap, floor, minimum, year } = d.overview;
  return {
    file: rosterFromSave(d),
    report: reportFromSave(d),
    user:
      d.controlledTeam === null
        ? null
        : (clubNamed(d.teams[d.controlledTeam])?.abbreviation ?? null),
    config: {
      name: "My NHL 27 franchise",
      ...(cap ? { cap } : {}),
      ...(floor ? { floor } : {}),
      ...(minimum ? { minimum } : {}),
      ...(year ? { startYear: year } : {}),
    },
  };
}
