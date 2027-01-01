import { draftEvidence, formerNames } from "./draftEvidence.mts";
import { destination } from "./draftEligibility.mts";
import { eligibility } from "./worldEligibility.mts";
import { plain } from "./art.mts";
import { D1, D3 } from "./collegeData.mts";
import { hash } from "./affiliate.mts";
import { person } from "./names.mts";
import { eligibleBackground, type BackgroundClub } from "./backgroundIndex.mts";
import type { League, Position } from "./types.mts";
import type { Entry } from "./hockeyWorld.mts";
import { missing } from "./hockeyWorld.mts";
import { loaded } from "./database.mts";
import { clubNames, missingLeagues, verifiedName } from "./realLeagues.mts";
function division(rows: typeof D1, third: boolean): Entry {
  const schools = new Map<string, { id: string; name: string; art: string; players: number }>();
  for (const row of rows) {
    const id = String(row.school),
      team = schools.get(id) ?? { id, name: row.team, art: row.team, players: 0 };
    team.players++;
    schools.set(id, team);
  }
  return {
    id: third ? "local-d3" : "local-d1",
    name: third ? "NCAA D3" : "NCAA",
    level: third ? "Division III" : "Division I",
    country: "USA",
    kind: "local",
    group: "College",
    teams: [...schools.values()],
    mark: "NCAA",
    tournament: false,
    coverage: rows.length + " players · 2026-27",
  };
}
const college = [division(D1, false), division(D3, true)];
const women =
  "Anna Emily Sarah Claire Emma Avery Marie Erin Kate Laura Jane Hannah Maya Julia Natalie Olivia Alexis Sydney".split(
    " ",
  );
const german =
  "Lukas Felix Florian Jonas Leon Tim Max Philipp Tobias Stefan Daniel Luca David Nico Julian Marco".split(
    " ",
  );
const surnames =
  "Schmid Wagner Huber Schneider Weber Müller Fischer Bauer Weber Meier Berger Graf Keller Koch Herzog".split(
    " ",
  );
function fill(e: Entry, c: BackgroundClub, season: number) {
  const players = [...c.players],
    used = new Set(players.map((x) => x.name));
  const junior = e.group === "Junior";
  const needs: Position[] = [
    "G",
    "G",
    "LD",
    "RD",
    "LD",
    "RD",
    "LD",
    "RD",
    ...Array<Position[]>(4).fill(["C", "LW", "RW"]).flat(),
  ];
  for (const player of players) {
    const at = needs.indexOf(player.position);
    if (at >= 0) needs.splice(at, 1);
  }
  for (let i = 0; i < needs.length; i++) {
    const position = needs[i],
      slot = needs.slice(0, i).filter((x) => x === position).length,
      key = ["depth", e.id, c.id, position, slot].join("/"),
      span = junior ? 4 : 12,
      cohort = season - ((season + hash(key)) % span),
      id = key + "/" + cohort;
    let seed = hash(id) >>> 0;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const pick = (pool: string[]) => pool[Math.floor(random() * pool.length)];
    let name: string;
    let attempts = 0;
    do {
      const candidate = person(random, e.country);
      name =
        (["GER", "SUI", "AUT"].includes(e.country)
          ? pick(german) + " " + pick(surnames)
          : e.name === "PWHL"
            ? pick(women) + " " + candidate.name.split(" ").at(-1)
            : candidate.name) + " (fictional)";
      if (++attempts > 40) name = name.replace(" (fictional)", " " + attempts + " (fictional)");
    } while (used.has(name));
    used.add(name);
    const birth =
      cohort -
      (junior ? 16 : 21) +
      "-" +
      String(1 + Math.floor(random() * 12)).padStart(2, "0") +
      "-" +
      String(1 + Math.floor(random() * 28)).padStart(2, "0");
    players.push({ id, name, birth, position });
  }
  return { ...c, players };
}
export function supported(entries: Entry[]) {
  return entries.filter(
    (e) =>
      e.name !== "NCAA" &&
      !e.name.startsWith("IIHF") &&
      !e.tournament &&
      (!e.field || e.field.clubs.every((c) => verifiedName(e.name, c.name))),
  );
}
function complete(e: Entry): Entry {
  if (e.kind !== "missing") return e;
  const clubs = clubNames(e.name).map((name, i) => ({ id: e.id + "/" + i, name, players: [] }));
  return {
    ...e,
    kind: "local",
    coverage: "Fictional rosters",
    field: { name: e.name, id: e.id, clubs },
    teams: clubs.map((c) => ({ id: c.id, name: c.name, art: c.name, players: 20 })),
  };
}
export function options(entries: Entry[], real?: boolean) {
  const base = supported(entries);
  const absent = real
    ? missingLeagues(base.flatMap((e) => (e.field ? [e.field] : [])))
        .filter((n) => n !== "NCAA")
        .map((n) => complete(missing(n)))
    : [];
  return [
    ...base.map((e) => ({
      ...e,
      teams: e.teams.map((t) => ({ ...t, players: Math.max(20, t.players ?? 0) })),
    })),
    ...absent,
  ];
}
export function directory(entries: Entry[], l: League): Entry[] {
  const residents = new Map<string, BackgroundClub["players"]>();
  const aliases = new Set(
    draftEvidence
      .filter(
        (x) =>
          formerNames[x.key] &&
          Object.values(l.players).some((p) => p.worldOrigin?.id === "person/" + x.key),
      )
      .map((x) => plain(formerNames[x.key]) + x.birth),
  );
  if (l.realCompetitions)
    for (const p of Object.values(l.players)) {
      if (
        (p.status !== "pool" && p.status !== "rights") ||
        p.contract ||
        p.abroad ||
        p.ahlDeal ||
        p.career.length ||
        p.minors?.length
      )
        continue;
      const where = destination(l, p);
      if (!where || where.league === "NCAA" || eligibility(where.league, p.birth, l.season).hold)
        continue;
      const key = where.league + "/" + where.team;
      const list = residents.get(key) ?? [];
      list.push({
        id: p.id,
        name: p.name,
        birth: p.birth,
        position: p.position,
        link: { career: l.id, season: String(l.season), player: p.id },
      });
      residents.set(key, list);
    }
  return [
    ...supported(entries)
      .flatMap((e) => (e.kind === "missing" ? loaded([complete(e)], l) : [e]))
      .map((e) => {
        if (!e.field || e.trimmed) return e;
        const eligible = eligibleBackground(l, e.field);
        const clubs = eligible.clubs.map((c) => {
          const people = residents.get(e.name + "/" + c.name) ?? [];
          const listed = c.players.filter(
            (x) =>
              !aliases.has(plain(x.name) + x.birth) &&
              !people.some(
                (p) => p.id === x.id || (p.birth === x.birth && plain(p.name) === plain(x.name)),
              ),
          );
          return fill(e, { ...c, players: [...listed, ...people] }, l.season);
        });
        return {
          ...e,
          field: { ...e.field, clubs },
          teams: e.teams.map((t, i) => ({ ...t, players: clubs[i].players.length })),
          coverage:
            clubs.reduce((n, c) => n + c.players.length, 0) + " players · includes fictional depth",
        };
      }),
    ...college,
  ];
}
