import {
  emptyStats,
  sideIndex,
  type MatchReport,
  type MatchSetup,
  type StatLine,
} from "../engine/contract.mts";
import { ageOn, clubOf } from "./core.mts";
import { hasTies, outcome, pointsOf } from "./eras.mts";
import { recordInjury } from "./injuries.mts";
import { rememberIce } from "./iceTime.mts";
import type { Game, League, SeasonLine } from "./types.mts";

export type Row = {
  clubId: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  /** Only in leagues with ties */
  t?: number;
  pts: number;
  rw: number;
  gf: number;
  ga: number;
  /** Wins, losses and the rest */
  home: [number, number, number];
  away: [number, number, number];
  form: string[];
};
type Score = { home: string; away: string; score: [number, number]; finish: string };
export const standings = (l: League, filter: (clubId: string) => boolean = () => true): Row[] =>
  tabulate(
    l,
    l.schedule.flatMap((g) =>
      g.result && !g.series ? [{ home: g.home, away: g.away, ...g.result }] : [],
    ),
  ).filter((r) => filter(r.clubId));
/** Standings from a list of finished games, best first */
export function tabulate(l: League, games: Score[]): Row[] {
  const rules = l.config,
    ties = hasTies(rules);
  const map = new Map(
    l.clubs.map((c): [string, Row] => [
      c.id,
      {
        clubId: c.id,
        gp: 0,
        w: 0,
        l: 0,
        otl: 0,
        ...(ties && { t: 0 }),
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
  for (const g of games) {
    const { score, finish } = g;
    [g.home, g.away].forEach((id, i) => {
      const r = map.get(id)!,
        won = score[i] > score[1 - i];
      // A shootout win counts as one goal in the score but not as a goal scored.
      const so = finish === "SO";
      r.gp++;
      r.gf += score[i] - Number(so && won);
      r.ga += score[1 - i] - Number(so && !won);
      const end = outcome(rules, score[i], score[1 - i], finish);
      (i ? r.away : r.home)[end === "W" ? 0 : end === "L" ? 1 : 2]++;
      r.pts += pointsOf[end];
      if (end === "W") {
        r.w++;
        if (finish === "REG") r.rw++;
      } else if (end === "L") r.l++;
      else if (end === "T") r.t = (r.t ?? 0) + 1;
      else r.otl++;
      r.form.push(end === "OTL" ? "OT" : end);
    });
  }
  return [...map.values()].sort(byRank);
}
const byRank = (a: Row, b: Row) =>
  b.pts - a.pts ||
  a.gp - b.gp ||
  b.rw - a.rw ||
  b.w - a.w ||
  b.gf - b.ga - (a.gf - a.ga) ||
  a.clubId.localeCompare(b.clubId);
/** Wins, losses and overtime losses. With ties: wins, losses, ties and any overtime losses. */
export const recordText = (r: Pick<Row, "w" | "l" | "otl" | "t">) =>
  [r.w, r.l, ...(r.t === undefined ? [r.otl] : r.otl ? [r.t, r.otl] : [r.t])].join("-");
export const conferenceOf = (l: League, name: string) =>
  standings(l, (id) => clubOf(l, id).conference === name);

export const blank = (season: number, playoffs: boolean, clubId: string): SeasonLine => ({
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
      into[k] === null || s[k] === null ? null : ((into[k] as number) ?? 0) + (s[k] as number)
    ) as number;
  return into;
}
/**
 * The two goalies who get the decision: whoever was in when the winning goal went in. In a
 * shootout or a tie that is the last one.
 */
export function goaliesOfRecord(r: MatchReport, setup?: MatchSetup): [string, string] {
  const now: [string, string] = setup
    ? [setup.teams[0].lines.goalies[0], setup.teams[1].lines.goalies[0]]
    : [...r.final.goalies];
  if (!setup || r.finish === "SO" || r.finish === "TIE") return [...r.final.goalies];
  const winner = Number(r.score[1] > r.score[0]),
    decisive = r.score[1 - winner] + 1;
  let goals = 0;
  for (const e of r.events) {
    if (!e.side) continue;
    const i = sideIndex(e.side);
    if (e.type === "goalie-change" && e.player) now[i] = e.player;
    if (e.type === "goal" && i === winner && ++goals === decisive) break;
  }
  return now;
}
// A documented first game, never inferred from current roster membership or
// background GP. Limit the public item to one standout per regular game.
function debutWatch(l: League, game: Game, r: MatchReport) {
  if (!game.result || game.series || l.level || r.engine.preview) return;
  const debut = Object.entries(r.final.players)
    .flatMap(([id, s]) => {
      if (!(s.toi >= 60) || s.g + s.a < 2) return [];
      const p = l.players[id];
      if (
        !p ||
        p.estimatedBirth ||
        p.position === "G" ||
        !p.clubId ||
        ![game.home, game.away].includes(p.clubId) ||
        !p.contract ||
        p.drafted?.year !== l.season ||
        ageOn(p.birth, game.date) !== 18 ||
        l.stats[id]?.gp ||
        p.career.some((line) => line.gp)
      )
        return [];
      const points = game.result!.goals.filter(
        (g) => g.clubId === p.clubId && (g.player === id || g.assists.includes(id)),
      ).length;
      return points === s.g + s.a
        ? [{ playerId: id, clubId: p.clubId, seconds: s.toi, points }]
        : [];
    })
    .sort((a, b) => b.points - a.points || a.playerId.localeCompare(b.playerId))[0];
  if (!debut) return;
  game.result.debut = debut;
  const p = l.players[debut.playerId];
  // A follow-up for a scout already covering this player and nation. No
  // automatic visit, extra confidence, or private projection in Social.
  if (
    !l.staff.some((s) => {
      const view = l.scouting.views?.[p.id]?.[s.id];
      return (
        s.clubId === l.user &&
        s.role === "Scout" &&
        l.scouting.assigned[s.id] === p.nation &&
        view &&
        view[0] <= game.date &&
        view[5] > 0 &&
        view[7] > 0
      );
    })
  )
    return;
  const latest = Math.max(l.serial, l.news[0]?.id ?? 0);
  l.news.unshift({
    id: (Math.floor(latest * 256) + 1) / 256,
    date: game.date,
    kind: "Scouting",
    playerId: p.id,
    title: "Prospect Watch: " + p.name + " breaks through at 18",
    body:
      "Our " +
      p.nation +
      " scout has a report on file. Check how he handles tougher matchups over the next few games before revising his projection.",
  });
  l.news.length = Math.min(l.news.length, 250);
}
/** Files a finished game: result, season statistics and injuries. */
export function fileGame(
  l: League,
  game: Game,
  r: MatchReport,
  injuryDate: (days: number, clubId: string | null) => string | { until: string; days: number },
  setup?: MatchSetup,
  exhibitionStats?: League["stats"],
  otherLevel: Pick<League, "stats" | "playoffStats"> | undefined = l.level
    ? undefined
    : l.affiliate,
) {
  if (game.result) throw Error("This game already has a result.");
  if (r.matchId !== game.id) throw Error("That result belongs to another game.");
  const clubs = [game.home, game.away];
  const goalies = goaliesOfRecord(r, setup);
  game.result = {
    score: r.score,
    finish: r.finish,
    shots: [r.final.teams[0].shots, r.final.teams[1].shots],
    engine: r.engine.id + " " + r.engine.version,
    preview: r.engine.preview,
    byPeriod: r.final.byPeriod,
    goalies,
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
  if (!exhibitionStats) debutWatch(l, game, r);
  const book = exhibitionStats ?? (game.series ? l.playoffStats : l.stats);
  if (!exhibitionStats && [game.home, game.away].includes(l.user)) rememberIce(l, r.final.players);
  for (const [id, s] of Object.entries(r.final.players)) {
    const p = l.players[id];
    if (!p || !s.toi) continue;
    const side = p.clubId === game.home ? 0 : 1;
    const line = (book[id] ??= blank(l.season, !!game.series, p.clubId ?? clubs[side]));
    {
      // Exhibition books retain their own stints, separate from regular and career totals.
      const team = clubs[side];
      const stints = (line.stints ??= []);
      let current = stints.at(-1);
      // An actual game at the other level separates two spells with the same club.
      const returned =
        current &&
        [otherLevel?.stats[id], otherLevel?.playoffStats[id]].some(
          (other) =>
            other?.season === line.season && (other.stints?.at(-1)?.[2] ?? "") > current![2],
        );
      if (!current || current[0] !== team || returned) {
        current = [team, game.date, game.date, 0, 0, 0, 0, 0, 0];
        stints.push(current);
      }
      current[2] = game.date;
      current[3]++;
      current[4] += s.toi;
      current[5] += s.g;
      current[6] += s.a;
      current[7] += s.sa;
      current[8] += s.ga;
    }
    addStats(line, s);
    line.gp++;
    // On every line of such a league, because a number one season lacks makes a career total unknown.
    if (hasTies(l.config)) line.t ??= 0;
    line.clubId = p.clubId ?? line.clubId;
    if (p.position !== "G" || goalies[side] !== id) continue;
    const won = r.score[side] > r.score[1 - side];
    const end = outcome(l.config, r.score[side], r.score[1 - side], r.finish);
    if (won) line.w++;
    else if (end === "T") line.t = (line.t ?? 0) + 1;
    else if (end === "L" || game.series) line.l++;
    else line.otl++;
    // A shutout belongs to a goalie who played the whole game.
    const alone = !Object.entries(r.final.players).some(
      ([other, q]) =>
        other !== id &&
        q.toi &&
        l.players[other]?.position === "G" &&
        l.players[other].clubId === p.clubId,
    );
    const against = r.score[1 - side] - Number(r.finish === "SO" && !won);
    if (!s.ga && !against && alone) line.so++;
  }
  if (l.config.injuries)
    for (const x of r.injuries) {
      const p = l.players[x.player];
      if (!p) continue;
      const recovery = injuryDate(x.days, p.clubId);
      recordInjury(p, l.date, {
        description: x.description,
        ...(typeof recovery === "string" ? { until: recovery } : recovery),
      });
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
  v === null || v === undefined ? "—" : v.toFixed(digits).replace(/^-(?=[0.]+$)/, "");
