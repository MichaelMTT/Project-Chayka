import { addDays } from "./core.mts";
import { validAppearances } from "./appearances.mts";
import { D1 } from "./collegeData.mts";
import { leagueOfTeam } from "./world.mts";
import { observedRate, seasonAge } from "./worldProgress.mts";
import type { League } from "./types.mts";

// Compare production within a league and role before ordering across contexts.
// Inputs deliberately omit Player, scout reports and team needs.
type Sample = Readonly<{
  id: string;
  group: string;
  rate: number;
  exposure: number;
  age?: number;
  lastDay?: number;
}>;
const valid = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const slot = (position: string) => (position === "G" ? "G" : position.endsWith("D") ? "D" : "F");

export function productionScores(
  samples: readonly Sample[],
  candidates: ReadonlySet<string>,
  through?: (day: number) => void,
) {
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
      let latest = target.lastDay ?? -1,
        wins = 0,
        peers = 0;
      for (const other of rows) {
        if (other.id === target.id) continue;
        if (target.age != null && (other.age == null || Math.abs(target.age - other.age) > 1))
          continue;
        latest = Math.max(latest, other.lastDay ?? -1);
        peers++;
        wins += target.rate > other.rate ? 1 : target.rate === other.rate ? 0.5 : 0;
      }
      if (peers < 3) continue;
      if (latest >= 0) through?.(latest);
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
// Later supplied seasons have no public source snapshot. Use only filed games,
// even when the player has since moved. A split season uses the competition
// with the most measured appearances. Ties have no single comparison group.
function recordedProduction(l: League, eligible: ReadonlySet<string>) {
  const samples: Sample[] = [];
  if (!eligible.size || !validDate(l.date)) return;
  for (const p of Object.values(l.players)) {
    if (
      !p.appearances?.length ||
      p.estimatedBirth ||
      !validDate(p.birth) ||
      !validAppearances(p.appearances, l.season, l.date)
    )
      continue;
    const goalie = p.position === "G";
    const groups = new Map<
      string,
      { gp: number; points: number; sa: number; ga: number; lastDay: number }
    >();
    for (const [season, league, , days, box] of p.appearances) {
      if (season !== l.season || !box || goalie !== (box.length === 5)) continue;
      const row = groups.get(league) ?? { gp: 0, points: 0, sa: 0, ga: 0, lastDay: 0 };
      row.gp += days.length;
      row.lastDay = days.at(-1)!;
      row.points += box[0] + box[1];
      if (box.length === 5) {
        row.sa += box[2];
        row.ga += box[3];
      }
      groups.set(league, row);
    }
    const [first, next] = [...groups.entries()].sort((a, b) => b[1].gp - a[1].gp);
    if (!first || first[1].gp === next?.[1].gp) continue;
    const [league, line] = first;
    // Same minimum as the dated college feed, plus a goalie shot sample.
    if (line.gp < 9 || (goalie && line.sa < 150)) continue;
    samples.push({
      id: p.id,
      group: league + "/" + slot(p.position),
      lastDay: line.lastDay,
      age: seasonAge(p, l.season),
      rate: goalie ? (line.sa - line.ga) / line.sa : line.points / line.gp,
      exposure: goalie ? Math.min(line.gp / 9, line.sa / 150) : line.gp / 9,
    });
  }
  let last = -1;
  const scores = productionScores(samples, eligible, (day) => {
    last = Math.max(last, day);
  });
  if (last < 0) return;
  return { date: addDays(l.season + "-07-01", last), scores };
}

const snapshot = "2026-12-31";
export function publicProduction(l: League, eligible: ReadonlySet<string>) {
  const samples: Sample[] = [];
  if (l.realCompetitions) {
    if (l.season > 2026) return recordedProduction(l, eligible);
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
