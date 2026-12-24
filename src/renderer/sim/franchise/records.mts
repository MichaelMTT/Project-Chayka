import { emptyStats, type MatchReport, type StatLine } from "../engine/contract.mts";
import { clubOf } from "./core.mts";
import type { Game, League, SeasonLine } from "./types.mts";

export type Row = {
  clubId: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  rw: number;
  gf: number;
  ga: number;
  home: [number, number, number];
  away: [number, number, number];
  form: string[];
};
export function standings(l: League, filter: (clubId: string) => boolean = () => true): Row[] {
  const map = new Map(
    l.clubs.map((c): [string, Row] => [
      c.id,
      {
        clubId: c.id,
        gp: 0,
        w: 0,
        l: 0,
        otl: 0,
        pts: 0,
        rw: 0,
        gf: 0,
        ga: 0,
        home: [0, 0, 0],
        away: [0, 0, 0],
        form: [],
      },
    ]),
  );
  for (const g of l.schedule) {
    if (!g.result || g.series) continue;
    const { score, finish } = g.result;
    [g.home, g.away].forEach((id, i) => {
      const r = map.get(id)!,
        won = score[i] > score[1 - i];
      // A shootout win counts as one goal in the score but not as a goal scored.
      const so = finish === "SO";
      r.gp++;
      r.gf += score[i] - Number(so && won);
      r.ga += score[1 - i] - Number(so && !won);
      const k = won ? 0 : finish === "REG" ? 1 : 2;
      (i ? r.away : r.home)[k]++;
      if (won) {
        r.w++;
        r.pts += 2;
        if (finish === "REG") r.rw++;
      } else if (finish === "REG") r.l++;
      else {
        r.otl++;
        r.pts++;
      }
      r.form.push(won ? "W" : finish === "REG" ? "L" : "OT");
    });
  }
  return [...map.values()].filter((r) => filter(r.clubId)).sort(byRank);
}
const byRank = (a: Row, b: Row) =>
  b.pts - a.pts ||
  a.gp - b.gp ||
  b.rw - a.rw ||
  b.w - a.w ||
  b.gf - b.ga - (a.gf - a.ga) ||
  a.clubId.localeCompare(b.clubId);
export const recordText = (r: Pick<Row, "w" | "l" | "otl">) => `${r.w}-${r.l}-${r.otl}`;
export const conferenceOf = (l: League, name: string) =>
  standings(l, (id) => clubOf(l, id).conference === name);

const blank = (season: number, playoffs: boolean, clubId: string): SeasonLine => ({
  ...emptyStats(),
  season,
  playoffs,
  clubId,
  gp: 0,
  w: 0,
  l: 0,
  otl: 0,
  so: 0,
});
export function addStats<T extends StatLine>(into: T, s: StatLine) {
  for (const k of Object.keys(s) as (keyof StatLine)[])
    // An engine without expected goals sends null. A season total is then unknown, not zero.
    (into as StatLine)[k] = (
      into[k] === null || s[k] === null ? null : (into[k] as number) + (s[k] as number)
    ) as number;
  return into;
}
/** Files a finished game: result, season statistics and injuries. */
export function fileGame(
  l: League,
  game: Game,
  r: MatchReport,
  injuryDate: (days: number) => string,
) {
  if (game.result) throw Error("This game already has a result.");
  if (r.matchId !== game.id) throw Error("That result belongs to another game.");
  const clubs = [game.home, game.away];
  game.result = {
    score: r.score,
    finish: r.finish,
    shots: [r.final.teams[0].shots, r.final.teams[1].shots],
    engine: r.engine.id + " " + r.engine.version,
    preview: r.engine.preview,
    byPeriod: r.final.byPeriod,
    stars: r.stars,
    goals: r.events
      .filter((e) => e.type === "goal")
      .map((e) => ({
        player: e.player!,
        clubId: clubs[e.side === "home" ? 0 : 1],
        period: e.period,
        clock: e.clock,
        assists: e.assists ?? [],
      })),
  };
  const book = game.series ? l.playoffStats : l.stats;
  for (const [id, s] of Object.entries(r.final.players)) {
    const p = l.players[id];
    if (!p || !s.toi) continue;
    const side = p.clubId === game.home ? 0 : 1;
    const line = (book[id] ??= blank(l.season, !!game.series, p.clubId ?? clubs[side]));
    addStats(line, s);
    line.gp++;
    line.clubId = p.clubId ?? line.clubId;
    if (p.position !== "G" || r.final.goalies[side] !== id) continue;
    const won = r.score[side] > r.score[1 - side];
    if (won) line.w++;
    else if (r.finish === "REG" || game.series) line.l++;
    else line.otl++;
    if (!s.ga && r.score[1 - side] === 0) line.so++;
  }
  if (l.config.injuries)
    for (const x of r.injuries) {
      const p = l.players[x.player];
      if (p) p.injury = { description: x.description, until: injuryDate(x.days) };
    }
}
export const points = (s: Pick<StatLine, "g" | "a">) => s.g + s.a;
export const savePct = (s: Pick<StatLine, "sa" | "ga">) => (s.sa ? (s.sa - s.ga) / s.sa : null);
export const gaa = (s: Pick<StatLine, "toi" | "ga">) => (s.toi ? (s.ga * 3600) / s.toi : null);
export const clock = (n: number) => {
  const s = Math.max(0, Math.ceil(n - 1e-6));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
export const share = (a: number, b: number) => (a + b ? a / (a + b) : null);
export const percent = (v: number | null, digits = 1) =>
  v === null ? "—" : (v * 100).toFixed(digits) + "%";
export const threes = (v: number | null) => (v === null ? "—" : v.toFixed(3).replace(/^0/, ""));
export const num = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? "—" : v.toFixed(digits);
