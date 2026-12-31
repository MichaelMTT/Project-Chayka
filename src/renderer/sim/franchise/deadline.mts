import { trait } from "./form.mts";
import { standings } from "./records.mts";
import { divisionPairs } from "./postseason.mts";
import type { League } from "./types.mts";

// A decision aid for the last calls, not a prediction saved in the career.
// Finish the unplayed schedule in paired samples using only results known
// today. Regress points percentage toward even over a short run of games.
// A winner gets two points and the losing club can get an overtime point.
export function deadlineChances(l: League) {
  const table = standings(l);
  const groups = [...new Set(l.clubs.map((c) => c.conference))].map((conf) =>
    l.clubs.filter((c) => c.conference === conf).map((c) => c.id),
  );
  const rate = new Map(table.map((r) => [r.clubId, (r.pts + 10) / (2 * r.gp + 20)]));
  const initial = new Map(table.map((r) => [r.clubId, r.pts]));
  const chances = new Map(table.map((r) => [r.clubId, 0]));
  const remaining = l.schedule.filter((g) => !g.result && !g.series);
  const played = table.reduce((sum, r) => sum + r.gp, 0);
  const extra = played ? table.reduce((sum, r) => sum + 2 * r.otl, 0) / played : 0;
  const samples = 32;
  for (let i = 0; i < samples; i++) {
    const points = new Map(initial);
    const draw = (key: string, salt: number) => {
      const u = trait(key, salt + Math.floor(i / 2));
      return i % 2 ? 1 - u : u;
    };
    for (const g of remaining) {
      const home = rate.get(g.home)!,
        away = rate.get(g.away)!;
      const win = (home * (1 - away)) / (home * (1 - away) + away * (1 - home));
      const [winner, loser] = draw(g.id, 0) < win ? [g.home, g.away] : [g.away, g.home];
      points.set(winner, points.get(winner)! + 2);
      if (draw(g.id, 100) < extra) points.set(loser, points.get(loser)! + 1);
    }
    for (const group of groups) {
      const order = [...group].sort(
        (a, b) => points.get(b)! - points.get(a)! || draw(a, 200) - draw(b, 200),
      );
      const qualified =
        divisionPairs(l, order)?.flat() ?? order.slice(0, l.config.playoffClubs / 2);
      for (const id of qualified) chances.set(id, chances.get(id)! + 1 / samples);
    }
  }
  return chances;
}
