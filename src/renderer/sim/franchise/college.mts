import { artRows, plain } from "./art.mts";
// Reconfirm the local identity against the dated draft link and NHL club roster.
// https://records.nhl.com/{cgy,sjs,sea}/overview/roster
export const confirmed = [
  ["ncaa-bu-2026-3", "Caleb Malhotra", "VAN", 3, "2008-06-02", "Boston University"],
  ["27498", "Carson Carels", "CGY", 6, "2008-06-23", "University of North Dakota"],
  ["27583", "Keaton Verhoeff", "SJS", 9, "2008-06-19", "University of North Dakota"],
  ["29574", "Chase Reid", "SEA", 7, "2007-12-30", "Michigan State University"],
] as const;
// Independently verified facts. The optional private listing never seeds a career.
// https://goterriers.com/sports/mens-ice-hockey/roster/caleb-malhotra/27818
// https://www.nhl.com/canucks/news/vancouver-canucks-select-caleb-malhotra-and-adam-novotny-on-day-1-of-the-2026-nhl-entry-draft
// https://www.nhl.com/news/2026-nhl-draft-1st-round-pick-signings-tracker
export function openingCollege(): CollegeRow[] {
  return confirmed.map(([unsignedId, name, club, , birth, team]) => ({
    key: "opening/" + unsignedId,
    unsignedId,
    name,
    birth,
    team,
    school: club === "VAN" ? 1 : club === "SEA" ? 2 : 3,
    position: club === "VAN" ? "C" : "D",
    rights: { club, date: "2026-12-30" },
    year: "Unknown",
    gp: null,
    goals: null,
    assists: null,
    saves: null,
    against: null,
  }));
}
const label = (x: unknown) => (typeof x === "string" && x.trim().length <= 128 ? x.trim() : "");
const count = (x: unknown) =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0 ? x : null;
export function collegeRows(input: unknown, local?: string) {
  const players = artRows(local);
  if (!Array.isArray(input) || !input.length || input.length > 4000)
    throw Error("Choose the D1 player listing.");
  const seen = new Set<string>(),
    schools = new Map<number, string>();
  return input
    .map((row) => {
      if (
        !row ||
        row.provider !== "Magisterial" ||
        row.season !== "2027" ||
        row.season_label !== "2026-27" ||
        row.sport !== "ice-hockey" ||
        row.gender !== "men" ||
        row.division !== "D1" ||
        row.listing_status !== "listed" ||
        !count(row.id) ||
        !count(row.team_id) ||
        !label(row.name) ||
        !label(row.team) ||
        row.key !== "magisterial:player:" + row.id ||
        seen.has(row.key) ||
        (schools.has(row.team_id) && schools.get(row.team_id) !== row.team)
      )
        throw Error("Inconsistent D1 identity or season.");
      seen.add(row.key);
      schools.set(row.team_id, row.team);
      const key: string = row.key,
        school: number = row.team_id,
        name = label(row.name),
        team = label(row.team);
      const position = label(row.position) || "Unknown",
        r = row.nhlRights;
      const rights =
        row.rightsStatus === "documented" &&
        r &&
        /^[A-Z]{3}$/.test(label(r.club)) &&
        /^2026-(08-04|12-30)$/.test(label(r.evidenceDate)) &&
        Array.isArray(r.sources) &&
        r.sources.some((s: unknown) => label(s).startsWith("https://www.nhl.com/"))
          ? { club: label(r.club), date: label(r.evidenceDate) }
          : null;
      const match = confirmed.find(
        ([id, who, club, pick, birth, university]) =>
          (club === "VAN" ? ["C", "F"].includes(position) : position === "D") &&
          who === name &&
          university === team &&
          rights?.club === club &&
          r.draftPick2026 === pick &&
          (club === "VAN" ||
            players.some(
              (p) =>
                p.game_id === id &&
                p.birth_date === birth &&
                plain(p.first_name + p.last_name) === plain(name) &&
                ["LD", "RD"].includes(p.position),
            )),
      );
      const stats = row.stats;
      return {
        unsignedId:
          match &&
          rights?.date === "2026-12-30" &&
          r.contractStatus === "unsigned" &&
          r.expiry == null &&
          r.sources.includes(
            "https://www.nhl.com/news/2026-nhl-draft-1st-round-pick-signings-tracker",
          )
            ? String(match[0])
            : undefined,
        birth: match?.[4] as string | undefined,
        key,
        school,
        name,
        team,
        position,
        rights,
        year: label(row.class_year) || "Unknown",
        gp: count(position === "G" ? stats?.g_gp : stats?.gp),
        goals: count(stats?.g),
        assists: count(stats?.a),
        saves: count(stats?.sv),
        against: count(stats?.ga),
      };
    })
    .sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name));
}
/** Optional private crosswalk. Never infer rights, eligibility, or a more precise position from it. */
export function withBirthDates(rows: CollegeRow[], input: unknown): CollegeRow[] {
  if (!Array.isArray(input) || !input.length || input.length > 4000)
    throw Error("Invalid birth date file.");
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const dates = new Map<string, string | undefined>();
  for (const item of input) {
    const row = byKey.get(item?.key);
    if (!row || item.season !== "2026-27" || row.school !== item.teamId)
      throw Error("Wrong player, school or season.");
    const value = label(item.birthDate),
      group = row.position === "C" ? "F" : row.position;
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      value <= "2026-12-31" &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value &&
      ["F", "D", "G"].includes(group) &&
      group === item.positionPublished &&
      label(item.source).startsWith("https://www.collegehockeynews.com/reports/roster/") &&
      (!row.birth || row.birth === value) &&
      !dates.has(row.key);
    dates.set(row.key, valid ? value : undefined);
  }
  return rows.map((row) => (dates.has(row.key) ? { ...row, birth: dates.get(row.key) } : row));
}
export type CollegeRow = ReturnType<typeof collegeRows>[number];
