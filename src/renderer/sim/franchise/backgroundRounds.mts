import { finnishDraw } from "./finnishDraw.mts";
import { finnishU20 } from "./finnishU20.mts";
import { eligibility } from "./worldEligibility.mts";
import { hash } from "./affiliate.mts";
import { addDays, between, daysBetween, pick, roll } from "./core.mts";
import { swedenGroup, swedenU20 } from "./swedenU20.mts";
import { czechDraw } from "./czechDraw.mts";
import { czechELJ } from "./czechELJ.mts";
import type { League, Position, WorldLine } from "./types.mts";
import type { WorldStanding } from "./world.mts";

type Club = {
  id: string;
  name: string;
  players: readonly { id: string; position: Position; birth?: string }[];
};
type Draw = { dates: string[]; pairs: (round: number) => [number, number][] };
type Field = {
  name?: string;
  simulatedGames?: number;
  id: string;
  clubs: readonly Club[];
  draw?: Draw;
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

function record(box: Box, side: Side, gf: number, ga: number, late: boolean, threePoints: boolean) {
  const { row, skaters, goalies } = side;
  row.gp++;
  row.gf += gf;
  row.ga += ga;
  const won = gf > ga;
  row[won ? "w" : late ? "otl" : "l"]++;
  row.pts += won ? (threePoints && !late ? 3 : 2) : Number(late);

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
export const firstSwedenRound = (season: number) => season + "-09-03";

/** The Swedish regular season repeats the two independent group rotations. */
function swedenDraw(season: number, clubs: readonly Club[]): Draw | undefined {
  const sorted = [...clubs].sort(byId);
  if (new Set(sorted.map((club) => club.id)).size !== 24 || sorted.length !== 24) return;
  const north: number[] = [],
    south: number[] = [];
  for (const [index, club] of sorted.entries()) {
    const group = swedenGroup(club.name);
    if (!group) return;
    (group === "Norra" ? north : south).push(index);
  }
  if (north.length !== 12 || south.length !== 12) return;

  const rotation = Array.from({ length: 11 }, (_, round) =>
    [north, south].flatMap((ring) => {
      const pairs = Array.from({ length: 6 }, (_, i): [number, number] => {
        const a = ring[i],
          b = ring[ring.length - 1 - i];
        return round % 2 ? [b, a] : [a, b];
      });
      ring.splice(1, 0, ring.pop()!);
      return pairs;
    }),
  );
  const start = firstSwedenRound(season),
    span = daysBetween(start, season + 1 + "-02-27");
  return {
    dates: Array.from({ length: 44 }, (_, round) =>
      addDays(start, Math.floor((span * round) / 43)),
    ),
    pairs: (round) => {
      const pairs = rotation[round % rotation.length];
      return Math.floor(round / rotation.length) % 2 ? pairs.map(([a, b]) => [b, a]) : pairs;
    },
  };
}

export function backgroundCalendar(season: number, league: Field, home?: League["eljHome"]) {
  if (league.name === finnishU20) {
    const draw = finnishDraw(season, league.clubs);
    return { games: draw?.dates.length ?? 0, dates: draw?.dates ?? [], draw };
  }
  if (league.name === czechELJ && league.draw)
    return { games: league.draw.dates.length, dates: league.draw.dates, draw: league.draw };
  if (league.name === swedenU20 || league.name === czechELJ) {
    const draw =
      league.name === czechELJ
        ? czechDraw(season, league.clubs, home)
        : swedenDraw(season, league.clubs);
    return { games: draw?.dates.length ?? 0, dates: draw?.dates ?? [], draw };
  }
  const n = league.clubs.length,
    games = league.simulatedGames ?? Math.max(0, 2 * (n - 1));
  const draw = league.draw;
  return { games, dates: draw?.dates ?? roundDates(season, n, games), draw };
}

/** Rebuild only the selected competition through the career date. No player ratings or save state. */
export function backgroundSeason(
  l: Pick<League, "season" | "date" | "config" | "eljHome">,
  league: Field,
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
  const { games, dates, draw } = backgroundCalendar(l.season, league, l.eljHome);
  const threePoints = league.name === czechELJ || league.name === finnishU20;
  // Fix one club, rotate the rest, then repeat with venues reversed. Odd fields rotate a bye.
  const ring: (Side | undefined)[] = [...sides];
  if (ring.length % 2) ring.push(undefined);

  for (const [round, date] of dates.entries()) {
    if (date > l.date) break;
    if (onlyToday && date !== l.date) {
      ring.splice(1, 0, ring.pop());
      continue;
    }
    // Optional draws index the same ID-sorted field and provide the home side first.
    const pairs = draw?.pairs(round);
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
      record(box, home, h, v, late, threePoints);
      record(box, away, v, h, late, threePoints);
    }
    ring.splice(1, 0, ring.pop());
  }
  const table = sides
    .map((s) => s.row)
    .sort(
      (a, b) =>
        b.pts - a.pts ||
        (league.name === finnishU20
          ? b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf
          : b.w - a.w || b.gf - b.ga - (a.gf - a.ga)) ||
        (a.team < b.team ? -1 : 1),
    );
  return { games, table, stats };
}
