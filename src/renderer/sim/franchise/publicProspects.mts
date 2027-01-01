import { D1 } from "./collegeData.mts";
import { leagueOfTeam } from "./world.mts";
import { observedRate, seasonAge } from "./worldProgress.mts";
import type { League } from "./types.mts";

// Compare production within a league and role before ordering across contexts.
// Inputs deliberately omit Player, scout reports and team needs.
type Sample = Readonly<{ id: string; group: string; rate: number; exposure: number; age?: number }>;
const valid = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const slot = (position: string) => (position === "G" ? "G" : position.endsWith("D") ? "D" : "F");

export function productionScores(samples: readonly Sample[], candidates: ReadonlySet<string>) {
  const groups = new Map<string, Sample[]>();
  for (const item of samples) {
    if (
      !Number.isFinite(item.rate) ||
      !Number.isFinite(item.exposure) ||
      item.exposure < 1 ||
      (item.age !== undefined && !valid(item.age))
    )
      continue;
    const rows = groups.get(item.group) ?? [];
    rows.push(item);
    groups.set(item.group, rows);
  }
  const scores = new Map<string, number>();
  for (const rows of groups.values())
    for (const target of rows) {
      if (!candidates.has(target.id)) continue;
      let wins = 0,
        peers = 0;
      for (const other of rows) {
        if (other.id === target.id) continue;
        if (target.age != null && (other.age == null || Math.abs(target.age - other.age) > 1))
          continue;
        peers++;
        wins += target.rate > other.rate ? 1 : target.rate === other.rate ? 0.5 : 0;
      }
      if (peers < 3) continue;
      // Three neutral comparisons and one qualifying sample shrink small fields
      // toward the middle. This is a relative production signal, not an NHL grade.
      scores.set(
        target.id,
        (((wins - peers / 2) / (peers + 3)) * target.exposure) / (target.exposure + 1),
      );
    }
  return scores;
}

const classYear = (year: string) => (/^(fr\.?|fy\.?|freshman|1st)$/i.test(year) ? "first" : year);
export function validDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
const snapshot = "2026-12-31";
export function publicProduction(l: League, eligible: ReadonlySet<string>) {
  const samples: Sample[] = [];
  if (l.realCompetitions) {
    // Snapshot has no exact ages for most classmates. Use the reported class
    // year instead. Never import results before the snapshot or roll it forward.
    if (l.season !== 2026 || l.date < snapshot) return;
    const links = new Map<string, string>();
    for (const id of eligible) {
      const player = l.players[id];
      const origin = player.worldOrigin;
      if (origin?.league === "NCAA") links.set(origin.id, id);
    }
    if (!links.size) return;
    for (const row of D1) {
      if (
        !row.year ||
        !valid(row.gp) ||
        row.gp < 9 ||
        !valid(row.goals) ||
        !valid(row.assists) ||
        !["F", "D"].includes(row.position)
      )
        continue;
      const linked = links.get("person/" + row.key);
      const player = linked ? l.players[linked] : null;
      if (
        player &&
        (player.name !== row.name ||
          player.birth !== row.birth ||
          player.worldOrigin?.team !== row.team ||
          slot(player.position) !== row.position)
      )
        continue;
      samples.push({
        id: linked ?? row.key,
        group: row.position + "/" + classYear(row.year),
        rate: (row.goals + row.assists) / row.gp,
        exposure: row.gp / 9,
      });
    }
    return { date: snapshot, scores: productionScores(samples, eligible) };
  }
  const world = l.world;
  if (
    !world?.stats ||
    world.season !== l.season ||
    !validDate(world.date) ||
    world.date > l.date ||
    world.date < l.season + "-07-01" ||
    world.date >= l.season + 1 + "-08-01"
  )
    return;
  for (const [id, line] of Object.entries(world.stats)) {
    if (!line || typeof line.team !== "string") continue;
    const p = l.players[id],
      competition = leagueOfTeam(line.team);
    if (!p || p.estimatedBirth || !competition || line.season !== world.season) continue;
    const min = Math.ceil(competition.games / 4);
    if (!valid(line.gp) || line.gp < min) continue;
    const goalie = p.position === "G";
    if (
      goalie
        ? !valid(line.sa) || line.sa < 150 || !valid(line.ga)
        : !valid(line.g) || !valid(line.a)
    )
      continue;
    const rate = observedRate(line, goalie);
    if (rate === null) continue;
    samples.push({
      id,
      group: competition.id + "/" + slot(p.position),
      age: seasonAge(p, l.season),
      rate,
      exposure: goalie ? Math.min(line.gp / min, line.sa! / 150) : line.gp / min,
    });
  }
  return { date: world.date, scores: productionScores(samples, eligible) };
}
