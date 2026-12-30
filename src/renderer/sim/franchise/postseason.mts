import { clubOf, roll, tell } from "./core.mts";
import { standings } from "./records.mts";
import { settleConditions } from "./conditions.mts";
import { turns } from "./scouting.mts";
import type { League } from "./types.mts";

// Each consecutive pair of series feeds one division final.
export function divisionPairs(l: League, ranked: string[]) {
  if (!l.config.nhlRules || l.config.playoffClubs !== 16 || l.config.startYear < 2026) return;
  const division = (id: string) => clubOf(l, id).division;
  const groups = [...new Set(ranked.map(division))].map((d) =>
    ranked.filter((id) => division(id) === d),
  );
  if (groups.length !== 2 || groups.some((g) => g.length < 3)) return;
  const automatic = new Set(groups.flatMap((g) => g.slice(0, 3)));
  const wild = ranked.filter((id) => !automatic.has(id));
  return groups.flatMap(([first, second, third], i) => [
    [first, wild[1 - i]],
    [second, third],
  ]);
}

// NHL 2026 combinations, in reverse standings order. Scale to the field in custom leagues.
export const combinations = [185, 135, 115, 95, 85, 75, 65, 60, 50, 35, 30, 25, 20, 15, 5, 5];
export function placeWinner<T>(order: T[], locked: Set<T>, id: T, i: number, draw: number) {
  const target = Math.max(draw, i - 10);
  const open = order.filter((team) => !locked.has(team) && team !== id);
  const slot = Math.max(0, order.slice(0, target).filter((team) => !locked.has(team)).length);
  open.splice(slot, 0, id);
  for (let k = 0; k < order.length; k++) if (!locked.has(order[k])) order[k] = open.shift()!;
  locked.add(id);
  locked.add(order[draw]);
}
export function lottery(l: League, out: string[]) {
  const history = (l.lotteryWins = (l.lotteryWins ?? []).filter((w) => w.year > l.season - 5));
  const order = [...out];
  const locked = new Set<string>();
  for (let draw = 0; draw < Math.min(2, out.length); draw++) {
    const hat = out
      .map((id, i) => ({ id, i, weight: combinations[i] ?? 5 }))
      .filter(({ id }) => !locked.has(id) && history.filter((w) => w.id === id).length < 2);
    if (!hat.length) break;
    let n = roll(l) * hat.reduce((sum, a) => sum + a.weight, 0);
    const { id, i } = hat.find((a) => (n -= a.weight) < 0)!;
    placeWinner(order, locked, id, i, draw);
    if (order.indexOf(id) < i) history.push({ id, year: l.season });
  }
  return order;
}

export function leagueDraft(l: League) {
  const table = standings(l).map((r) => r.clubId);
  const leaders = new Map<string, string>();
  for (const id of table) {
    const d = clubOf(l, id).division;
    if (!leaders.has(d)) leaders.set(d, id);
  }
  const rounds = Math.log2(l.config.playoffClubs);
  const tier = (id: string) => {
    const series = l.series.filter((s) => s.clubs.includes(id)).at(-1);
    if (!series) return 0;
    if (series.round === rounds) return series.winner === id ? 5 : 4;
    if (series.round === rounds - 1) return 3;
    return leaders.get(clubOf(l, id).division) === id ? 2 : 1;
  };
  table.reverse();
  const rest = table.filter(tier).sort((a, b) => tier(a) - tier(b));
  l.draft = {
    order: [
      ...lottery(
        l,
        table.filter((id) => !tier(id)),
      ),
      ...rest,
    ],
    made: [],
  };
  settleConditions(l, "draft");
  const mine = turns(l)
    .filter((t) => t.clubId === l.user)
    .slice(0, 3);
  tell(
    l,
    "Scouting",
    "Draft day",
    mine.length
      ? "The lottery has been drawn. Home shows the order, and where you pick."
      : "You have no picks this year.",
  );
}
