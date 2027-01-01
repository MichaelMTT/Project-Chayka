import { eligibility } from "./worldEligibility.mts";
import { hash } from "./affiliate.mts";
import { addDays, between, daysBetween, pick, roll } from "./core.mts";
import type { League, Position, WorldLine } from "./types.mts";
import type { WorldStanding } from "./world.mts";

type Club = {
  id: string;
  name: string;
  players: readonly { id: string; position: Position; birth?: string }[];
};
type Side = {
  overage: Set<WorldLine>;
  row: WorldStanding;
  skaters: WorldLine[];
  goalies: WorldLine[];
};
type Box = { rng: number };
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function poisson(box: Box, mean: number) {
  const stop = Math.exp(-mean);
  let n = 0;
  for (let p = roll(box); p > stop; p *= roll(box)) n++;
  return n;
}

function record(box: Box, side: Side, gf: number, ga: number, late: boolean) {
  const { row, skaters, goalies } = side;
  row.gp++;
  row.gf += gf;
  row.ga += ga;
  row[gf > ga ? "w" : late ? "otl" : "l"]++;
  row.pts = row.w * 2 + row.otl;

  let slots = 3;
  if (goalies.length) {
    const goalie = pick(box, goalies);
    if (side.overage.has(goalie)) slots--;
    goalie.gp++;
    goalie.w = (goalie.w ?? 0) + Number(gf > ga);
    goalie.ga = (goalie.ga ?? 0) + ga;
    goalie.sa = (goalie.sa ?? 0) + ga + poisson(box, 26);
  }

  // Sample without replacement. Vacant slots can score without inventing named players.
  const dressed = skaters.slice();
  for (let i = 0; i < Math.min(18, dressed.length); i++) {
    const j = between(box, i, dressed.length - 1);
    [dressed[i], dressed[j]] = [dressed[j], dressed[i]];
    if (side.overage.has(dressed[i])) {
      if (slots === 0) {
        dressed.splice(i, 1);
        i--;
        continue;
      }
      slots--;
    }
    dressed[i].gp++;
  }
  dressed.length = 18;
  for (let k = 0; k < gf; k++) {
    const pool = dressed.slice();
    const draw = () => pool.splice(between(box, 0, pool.length - 1), 1)[0];
    const scorer = draw();
    if (scorer) scorer.g++;
    const helped = roll(box);
    for (const chance of [0.93, 0.72]) {
      if (helped >= chance) break;
      const helper = draw();
      if (helper) helper.a++;
    }
  }
}

// The same calendar drives the read model and forward-only career observations.
export function roundDates(season: number, n: number, games: number) {
  if (n < 2 || !games) return [];
  const rounds = games + (n % 2 ? games / (n - 1) : 0);
  const start = season + "-10-07",
    span = daysBetween(start, season + 1 + "-03-28");
  return Array.from({ length: Math.ceil(rounds) }, (_, r) =>
    addDays(start, Math.floor((span * r) / Math.max(1, rounds - 1))),
  );
}
/** Rebuild only the selected competition through the career date. No player ratings or save state. */
export function backgroundSeason(
  l: Pick<League, "season" | "date" | "config">,
  league: {
    name?: string;
    simulatedGames?: number;
    id: string;
    clubs: readonly Club[];
    draw?: { dates: string[]; pairs: (round: number) => [number, number][] };
  },
  onlyToday = false,
): { games: number; table: WorldStanding[]; stats: Map<string, WorldLine> } {
  const stats = new Map<string, WorldLine>();
  const sides = [...league.clubs].sort(byId).map((club): Side => {
    const team = club.id;
    const row = { team, gp: 0, w: 0, l: 0, otl: 0, pts: 0, gf: 0, ga: 0 };
    const overage = new Set<WorldLine>();
    const skaters: WorldLine[] = [],
      goalies: WorldLine[] = [];
    for (const p of [...club.players].sort(
      (a, b) => byId(a, b) || (a.position < b.position ? -1 : Number(a.position > b.position)),
    )) {
      if (
        stats.has(p.id) ||
        (p.birth && league.name && eligibility(league.name, p.birth, l.season).hold)
      )
        continue;
      const line = { season: l.season, team, gp: 0, g: 0, a: 0 };
      if (
        league.name &&
        ["OHL", "WHL", "QMJHL"].includes(league.name) &&
        p.birth &&
        l.season - Number(p.birth.slice(0, 4)) === 20
      )
        overage.add(line);
      stats.set(p.id, line);
      (p.position === "G" ? goalies : skaters).push(line);
    }
    return { row, skaters, goalies, overage };
  });
  const games = league.simulatedGames ?? Math.max(0, 2 * (sides.length - 1));
  // Fix one club, rotate the rest, then repeat with venues reversed. Odd fields rotate a bye.
  const ring: (Side | undefined)[] = [...sides];
  if (ring.length % 2) ring.push(undefined);

  const dates = league.draw?.dates ?? roundDates(l.season, sides.length, games);
  for (const [round, date] of dates.entries()) {
    if (date > l.date) break;
    if (onlyToday && date !== l.date) {
      ring.splice(1, 0, ring.pop());
      continue;
    }
    // Optional draws index the same ID-sorted field and provide the home side first.
    const pairs = league.draw?.pairs(round);
    for (let i = 0; i < (pairs?.length ?? ring.length / 2); i++) {
      const a = pairs ? sides[pairs[i][0]] : ring[i],
        b = pairs ? sides[pairs[i][1]] : ring[ring.length - 1 - i];
      if (!a || !b) continue;
      const [home, away] = pairs || round % 2 === 0 ? [a, b] : [b, a];
      const box = {
        rng: hash(
          [
            "background",
            l.config.seed,
            l.season,
            league.id,
            date,
            home.row.team,
            away.row.team,
          ].join("/"),
        ),
      };
      let h = poisson(box, 3.25),
        v = poisson(box, 3.1);
      const late = h === v;
      if (late) {
        if (roll(box) < 0.52) h++;
        else v++;
      }
      record(box, home, h, v, late);
      record(box, away, v, h, late);
    }
    ring.splice(1, 0, ring.pop());
  }
  const table = sides
    .map((s) => s.row)
    .sort(
      (a, b) =>
        b.pts - a.pts || b.w - a.w || b.gf - b.ga - (a.gf - a.ga) || (a.team < b.team ? -1 : 1),
    );
  return { games, table, stats };
}
