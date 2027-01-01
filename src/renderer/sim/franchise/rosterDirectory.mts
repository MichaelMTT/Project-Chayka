import { finnishU20 } from "./finnishU20.mts";
import { czechELJ } from "./czechELJ.mts";
import { swedenU20 } from "./swedenU20.mts";
import { collegeProspects } from "./collegePath.mts";
import { draftEvidence, formerNames } from "./draftEvidence.mts";
import { destination } from "./draftEligibility.mts";
import { eligibility } from "./worldEligibility.mts";
import { plain } from "./art.mts";
import { D1, D3 } from "./collegeData.mts";
import { hash } from "./affiliate.mts";
import { depthName, person } from "./names.mts";
import {
  eligibleBackground,
  type BackgroundClub,
  type BackgroundPerson,
} from "./backgroundIndex.mts";
import type { League, Position } from "./types.mts";
import type { Entry } from "./hockeyWorld.mts";
import { missing } from "./hockeyWorld.mts";
import { loaded } from "./database.mts";
import { fallbackClubs, missingLeagues, verifiedName } from "./realLeagues.mts";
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
const neighbor: Record<string, string> = {
  [swedenU20]: "FIN",
  Mestis: "SWE",
  HockeyAllsvenskan: "FIN",
  "Extraliga ledniho hokeje": "SVK",
  USHL: "CAN",
  ECHL: "USA",
};
function cover(needs: Position[], position: Position) {
  const at = needs.indexOf(position);
  if (at < 0) return false;
  needs.splice(at, 1);
  return true;
}
function fill(e: Entry, c: BackgroundClub, season: number, regionalDepthFrom?: number) {
  const players = [...c.players],
    used = new Set(players.map((x) => x.name));
  const junior = e.group === "Junior";
  const formation: Position[] = [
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
  const needs = [...formation];
  for (const player of players) cover(needs, player.position);
  if (e.name === "QMJHL") {
    const vacancies = [...formation],
      overage: Position[] = [];
    for (const player of players)
      if (season - Number(player.birth.slice(0, 4)) === 20) overage.push(player.position);
      else cover(vacancies, player.position);

    // Use the same three-player limit as the dressing simulation. The
    // formation lists goalies first, and a needed goalie uses one slot.
    let slots = overage.includes("G") && !vacancies.includes("G") ? 2 : 3;
    for (const position of [...vacancies]) {
      if (!slots) break;
      if (!cover(overage, position)) continue;
      cover(vacancies, position);
      slots--;
    }
    // Generate the old slots in their original order so their names,
    // including any collision adjustments, stay stable when adding depth.
    for (const position of needs) cover(vacancies, position);
    needs.push(...vacancies);
  }
  for (let i = 0; i < needs.length; i++) {
    const position = needs[i],
      slot = needs.slice(0, i).filter((x) => x === position).length,
      key = ["depth", e.id, c.id, position, slot].join("/"),
      span =
        e.name === czechELJ || e.name === finnishU20
          ? 2
          : e.name === swedenU20
            ? 3
            : junior
              ? 4
              : 12,
      cohort = season - ((season + hash(key)) % span),
      id = key + "/" + cohort;
    // Keep established depth identities. For later intakes in nearby
    // markets, model occasional imports without assigning any rights.
    const region =
      (e.name === swedenU20 || (regionalDepthFrom !== undefined && cohort >= regionalDepthFrom)) &&
      neighbor[e.name] &&
      hash("import/" + id) % 10 === 0
        ? neighbor[e.name]
        : e.country;
    let seed = hash(id) >>> 0;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const pick = (pool: string[]) => pool[Math.floor(random() * pool.length)];
    const stableSlots = e.name === swedenU20 || e.name === czechELJ || e.name === finnishU20;
    const index = stableSlots ? formation.flatMap((p, j) => (p === position ? [j] : []))[slot] : 0;
    let name: string;
    let attempts = 0;
    do {
      if (stableSlots) {
        name = depthName(region, hash("name/" + id), index, formation.length) + " (fictional)";
        break;
      }
      const candidate = person(random, region);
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
      (e.name === czechELJ || e.name === finnishU20
        ? 18
        : e.name === swedenU20
          ? 17
          : junior
            ? 16
            : 21) +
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
  const clubs = fallbackClubs(e.name);
  return {
    ...e,
    kind: "local",
    coverage: "Fictional rosters",
    field: {
      name: e.name,
      id: e.id,
      clubs,
      ...((e.name === swedenU20 || e.name === finnishU20) && { simulatedGames: 44 }),
      ...(e.name === czechELJ && { simulatedGames: 45 }),
    },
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
  const projected = supported(entries)
    .flatMap((e) => {
      if (e.kind === "missing") return loaded([complete(e)], l);
      if (e.field?.partial && !e.trimmed && l.database) return loaded(options([e]), l);
      return [e];
    })
    .map((entry) => ({
      entry,
      field:
        entry.field && !entry.trimmed
          ? { ...entry.field, clubs: eligibleBackground(l, entry.field).clubs }
          : undefined,
    }));
  const linked = new Map<string, BackgroundPerson | null>();
  const rejected = new Set<BackgroundPerson>();
  if (l.realCompetitions)
    for (const { entry, field } of projected)
      for (const club of field?.clubs ?? [])
        for (const row of club.players) {
          const link = row.link;
          if (link?.career !== l.id || link.season !== String(l.season) || row.id === link.player)
            continue;
          const player = l.players[link.player];
          if (
            !player ||
            player.birth !== row.birth ||
            player.position !== row.position ||
            plain(player.name) !== plain(row.name)
          )
            continue;
          // A locally linked season may override inferred placement. A saved
          // affiliation or conflicting sources cannot be relabelled by this view.
          const saved = player.worldOrigin && destination(l, player);
          if (
            player.abroad ||
            player.ahlDeal ||
            (saved && (saved.league !== entry.name || saved.team !== club.name))
          ) {
            rejected.add(row);
            continue;
          }
          const other = linked.get(player.id);
          if (other !== undefined) {
            if (other) rejected.add(other);
            rejected.add(row);
            linked.set(player.id, null);
          } else linked.set(player.id, row);
        }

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
  const finnishId = projected.find((e) => e.entry.name === finnishU20)?.entry.id;
  const juniorId = projected.find((e) => e.entry.name === czechELJ)?.entry.id;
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
      const where = destination(l, p, p.nation === "FIN" ? finnishId : juniorId);
      if (
        linked.get(p.id) ||
        !where ||
        where.league === "NCAA" ||
        where.league === "NCAA D3" ||
        eligibility(where.league, p.birth, l.season).hold
      )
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
    ...projected.map(({ entry: e, field }) => {
      if (!field) return e;
      const clubs = field.clubs.map((c) => {
        const people = residents.get(e.name + "/" + c.name) ?? [];
        const listed = c.players.filter(
          (x) =>
            !rejected.has(x) &&
            !aliases.has(plain(x.name) + x.birth) &&
            !people.some(
              (p) => p.id === x.id || (p.birth === x.birth && plain(p.name) === plain(x.name)),
            ),
        );
        return fill(e, { ...c, players: [...listed, ...people] }, l.season, l.regionalDepthFrom);
      });
      return {
        ...e,
        field: { ...field, clubs },
        teams: e.teams.map((t, i) => ({ ...t, players: clubs[i].players.length })),
        coverage:
          clubs.reduce((n, c) => n + c.players.length, 0) + " players · includes fictional depth",
      };
    }),
    ...college.map((e) =>
      l.season >= 2027 && l.realCompetitions && l.config.nhlRules
        ? {
            ...e,
            coverage:
              collegeProspects(l, e.id === "local-d3" ? "NCAA D3" : "NCAA").length +
              " career prospects · 2026–27 archive",
          }
        : e,
    ),
  ];
}
