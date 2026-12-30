import { addDays, clubOf } from "./core.mts";
import { divisionPairs } from "./postseason.mts";
import { conferenceOf, standings } from "./records.mts";
import type { Game, League, Series } from "./types.mts";

/*
 * Playoff series. The NHL and the AHL play them by the same rules, each on its own schedule. Every id
 * of an AHL series starts with its own mark, because both leagues use the same club ids.
 */
/** Which club of a series is at home in each game */
export const homeIce: Record<number, number[]> = {
  3: [0, 1, 0],
  5: [0, 0, 1, 1, 0],
  7: [0, 0, 1, 1, 0, 1, 0],
};
const pairUp = (l: League, round: number, seeds: string[], conference: string, offset = 0) => {
  for (let i = 0; i < seeds.length / 2; i++)
    l.series.push({
      id: `${l.level ? "a-" : ""}${l.season}-r${round}-${conference}-${i + offset}`,
      round,
      clubs: [seeds[i], seeds[seeds.length - 1 - i]],
      wins: [0, 0],
      conference,
    });
};
export function openSeries(l: League) {
  for (const name of new Set(l.clubs.map((c) => c.conference))) {
    const ranked = conferenceOf(l, name).map((r) => r.clubId);
    const pairs = divisionPairs(l, ranked);
    if (pairs) pairs.forEach((pair, i) => pairUp(l, 1, pair, name, i));
    else pairUp(l, 1, ranked.slice(0, l.config.playoffClubs / 2), name);
  }
}
export function scheduleSeries(l: League) {
  for (const s of l.series) {
    if (s.winner || l.schedule.some((g) => g.series === s.id && !g.result)) continue;
    const n = s.wins[0] + s.wins[1];
    const at = homeIce[l.config.bestOf][n];
    l.schedule.push({
      id: `${s.id}-g${n + 1}`,
      series: s.id,
      date: addDays(l.date, n ? 1 : 1 + (l.series.indexOf(s) % 2)),
      home: s.clubs[at],
      away: s.clubs[1 - at],
    });
  }
}
/** Counts a played game, and pairs the next round once a round is over. */
export function playSeries(l: League, game: Game): { series: Series; champion?: string } {
  const s = l.series.find((x) => x.id === game.series)!;
  const [h, a] = game.result!.score;
  const winner = h > a ? game.home : game.away;
  s.wins[s.clubs.indexOf(winner)]++;
  if (Math.max(...s.wins) <= l.config.bestOf / 2) return { series: s };
  s.winner = winner;
  const current = l.series.filter((x) => x.round === s.round);
  if (current.some((x) => !x.winner)) return { series: s };
  const rank = standings(l).map((r) => r.clubId);
  const alive = current.map((x) => x.winner!).sort((x, y) => rank.indexOf(x) - rank.indexOf(y));
  if (alive.length === 1) return { series: s, champion: alive[0] };
  if (
    s.round === 1 &&
    divisionPairs(
      l,
      rank.filter((id) => clubOf(l, id).conference === s.conference),
    )
  )
    for (let i = 0; i < current.length; i += 2) {
      const pair = current.slice(i, i + 2).map((x) => x.winner!);
      pair.sort((x, y) => rank.indexOf(x) - rank.indexOf(y));
      pairUp(l, 2, pair, current[i].conference, i / 2);
    }
  else if (alive.length === 2) pairUp(l, s.round + 1, alive, "Final");
  else
    for (const name of new Set(l.clubs.map((c) => c.conference)))
      pairUp(
        l,
        s.round + 1,
        alive.filter((id) => clubOf(l, id).conference === name),
        name,
      );
  return { series: s };
}
