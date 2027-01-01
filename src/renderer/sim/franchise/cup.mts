import {
  defaultTactics,
  type MatchReport,
  type MatchSetup,
  type Position,
} from "../engine/contract.mts";
import { clock } from "./records.mts";
import { hash } from "./affiliate.mts";
import { ageOn, clubOf, overall, roll, tell } from "./core.mts";
import { makePlayer } from "./create.mts";
import { autoLines } from "./lines.mts";
import { person } from "./names.mts";
import type { CupGame, League, Player, WorldLine } from "./types.mts";
import { inWorld } from "./world.mts";

/**
 * The world juniors: six national teams of players under 20, from December 26 to January 5, on the
 * match engine. Teams come from the prospect leagues. A nation that is short takes camp players,
 * who belong to nobody and leave no statistics behind.
 */
export const cupNations: Record<string, { name: string; field: string; trim: string }> = {
  CAN: { name: "Canada", field: "#a3202a", trim: "#f6d5d5" },
  USA: { name: "United States", field: "#1f3f7a", trim: "#e98a8a" },
  SWE: { name: "Sweden", field: "#1d5fa0", trim: "#f2c94c" },
  FIN: { name: "Finland", field: "#2b4a6f", trim: "#cfe6ff" },
  CZE: { name: "Czechia", field: "#7c2836", trim: "#a9c4ec" },
  SVK: { name: "Slovakia", field: "#2c5a52", trim: "#e7c2c2" },
};
const nations = Object.keys(cupNations);
export const nationTeam = (nation: string) => cupNations[nation].name + " juniors";
export const cupDays = (season: number) => ({
  group: ["12-26", "12-27", "12-29", "12-30"]
    .map((d) => `${season}-${d}`)
    .concat(`${season + 1}-01-01`),
  semis: `${season + 1}-01-03`,
  finals: `${season + 1}-01-05`,
});
/** Players at the tournament on a day. Their clubs play without them. */
export const atCup = (l: League, date: string): Set<string> => {
  const days = cupDays(l.season);
  return l.cup?.season === l.season && date >= days.group[0] && date <= days.finals
    ? new Set(Object.values(l.cup.teams).flat())
    : new Set();
};
const spots: Position[] = [
  ...(["C", "LW", "RW", "C", "LW", "RW", "C", "LW", "RW", "C", "LW", "RW"] as const),
  ...(["LD", "RD", "LD", "RD", "LD", "RD", "G", "G"] as const),
];
const young = (l: League, p: Player) =>
  inWorld(l, p) &&
  ageOn(p.birth, l.season + "-12-31") >= 14 &&
  ageOn(p.birth, l.season + "-12-31") < 20 &&
  p.nation in cupNations;
function camp(l: League, nation: string): Player[] {
  const box = { rng: hash([l.config.seed, "cup", nation, l.season].join("/")), serial: 0 };
  return spots.map((position, i) => ({
    ...makePlayer(box, position, l.cup!.level + (i % 4), 19, l.season + "-12-26"),
    ...person(() => roll(box), nation),
    id: `j-${nation}-${i + 1}`,
  }));
}
function side(l: League, nation: string): MatchSetup["teams"][number] {
  const own = l.cup!.teams[nation].map((id) => l.players[id]).filter((p) => p && inWorld(l, p));
  const players = [...own, ...camp(l, nation)];
  const lines = autoLines(players)!;
  const ids = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
  const { name, field, trim } = cupNations[nation];
  return {
    clubId: nation,
    name,
    short: nation,
    colors: { field, trim },
    players: players
      .filter((p) => ids.has(p.id))
      .map(({ id, name, number, position, shoots, ratings }) => ({
        id,
        name,
        number,
        position,
        shoots,
        ratings: { ...ratings },
      })),
    lines,
    tactics: { ...defaultTactics },
    matching: [],
    instructions: {},
  };
}
/** Names the teams and draws up the group games. */
export function openCup(l: League) {
  const all = Object.values(l.players).filter((p) => young(l, p));
  const shown = all.map(overall).sort((a, b) => a - b);
  l.cup = {
    season: l.season,
    // Camp players are as good as a prospect in the lower third.
    level: shown[Math.floor(shown.length / 3)] ?? 58,
    teams: Object.fromEntries(nations.map((n) => [n, []])),
    games: [],
    stats: {},
  };
  for (const n of nations) {
    const own = all.filter((p) => p.nation === n);
    const lines = autoLines([...own, ...camp(l, n)])!;
    const ids = new Set([...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies]);
    l.cup.teams[n] = own.filter((p) => ids.has(p.id)).map((p) => p.id);
  }
  cupDays(l.season).group.forEach((date, r) => {
    const ring = [nations[0], ...[0, 1, 2, 3, 4].map((i) => nations[1 + ((i + r) % 5)])];
    for (let i = 0; i < 3; i++) {
      const [home, away] = r % 2 ? [ring[5 - i], ring[i]] : [ring[i], ring[5 - i]];
      add(l, date, home, away, "Group");
    }
  });
  const mine = Object.values(l.cup.teams)
    .flat()
    .filter((id) => l.players[id].clubId === l.user)
    .map((id) => `${l.players[id].name} (${l.players[id].nation})`);
  tell(
    l,
    "Scouting",
    "The world juniors begin",
    `Six nations play until January 5. ${mine.length ? `Your picks there: ${mine.join(", ")}.` : "None of your picks are there."}`,
  );
}
function add(l: League, date: string, home: string, away: string, stage: CupGame["stage"]) {
  l.cup!.games.push({ id: `cup-${l.season}-${l.cup!.games.length + 1}`, date, home, away, stage });
}
export const cupGames = (l: League) =>
  l.cup?.season === l.season ? l.cup.games.filter((g) => g.date === l.date && !g.score) : [];
export const cupSetup = (l: League, g: CupGame): MatchSetup => ({
  matchId: g.id,
  seed: hash(l.config.seed + g.id),
  teams: [side(l, g.home), side(l, g.away)],
  rules: { playoff: g.stage !== "Group", injuries: false },
});
export type CupRow = {
  nation: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  gf: number;
  ga: number;
};
export function cupTable(l: League): CupRow[] {
  const rows = nations.map((nation): CupRow => {
    const r = { nation, gp: 0, w: 0, l: 0, otl: 0, pts: 0, gf: 0, ga: 0 };
    for (const g of l.cup?.games ?? []) {
      if (!g.score || g.stage !== "Group" || ![g.home, g.away].includes(nation)) continue;
      const i = g.home === nation ? 0 : 1,
        [us, them] = [g.score[i], g.score[1 - i]];
      r.gp++;
      r.gf += us;
      r.ga += them;
      if (us > them) r.w++;
      else if (g.finish === "REG") r.l++;
      else r.otl++;
    }
    return { ...r, pts: r.w * 2 + r.otl };
  });
  return rows.sort(
    (a, b) => b.pts - a.pts || b.w - a.w || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf,
  );
}
const winner = (g: CupGame) => (g.score![0] > g.score![1] ? g.home : g.away);
const loser = (g: CupGame) => (g.score![0] > g.score![1] ? g.away : g.home);
export function fileCup(l: League, g: CupGame, r: MatchReport) {
  if (g.score) throw Error("This game already has a result.");
  g.score = r.score;
  g.finish = r.finish;
  for (const [i, nation] of [g.home, g.away].entries())
    for (const id of l.cup!.teams[nation]) {
      const s = r.final.players[id];
      if (!s?.toi) continue;
      const line: WorldLine = (l.cup!.stats[id] ??= {
        season: l.season,
        team: nationTeam(nation),
        gp: 0,
        g: 0,
        a: 0,
      });
      line.gp++;
      line.g += s.g;
      line.a += s.a;
      if (l.players[id]?.position !== "G") continue;
      line.sa = (line.sa ?? 0) + s.sa;
      line.ga = (line.ga ?? 0) + s.ga;
      line.w = (line.w ?? 0) + Number(r.final.goalies[i] === id && r.score[i] > r.score[1 - i]);
    }
  // A filed box score supports one public headline, never an extra scout observation.
  const standout = [g.home, g.away]
    .flatMap((nation) =>
      l.cup!.teams[nation].flatMap((id) => {
        const row = r.final.players[id],
          p = l.players[id];
        return p && p.position !== "G" && row?.toi > 0 && row.g + row.a >= 4
          ? [{ id, nation, points: row.g + row.a, row }]
          : [];
      }),
    )
    .sort((a, b) => b.points - a.points || b.row.g - a.row.g || a.id.localeCompare(b.id))[0];
  if (standout) {
    const { id, nation, points, row } = standout,
      line = l.cup!.stats[id],
      opponent = nation === g.home ? g.away : g.home;
    g.standout = { playerId: id, goals: row.g, assists: row.a };
    // Use the same news boundaries as record notices. Never consume future career IDs.
    const latest = Math.max(l.serial, l.news[0]?.id ?? 0);
    l.news.unshift({
      id: (Math.floor(latest * 256) + 1) / 256,
      date: g.date,
      kind: "Scouting",
      playerId: id,
      title: `World Juniors: ${l.players[id].name} puts up ${points} points`,
      body: `${cupNations[nation].name} vs. ${cupNations[opponent].name} · ${g.stage} · ${row.g} G, ${row.a} A in ${clock(row.toi)}. Tournament total: ${line.g + line.a} points in ${line.gp} ${line.gp === 1 ? "game" : "games"}.`,
    });
    l.news.length = Math.min(l.news.length, 250);
  }
  const { games } = l.cup!,
    days = cupDays(l.season);
  if (games.some((x) => !x.score)) return;
  if (g.stage === "Group") {
    const [a, b, c, d] = cupTable(l).map((x) => x.nation);
    add(l, days.semis, a, d, "Semifinal");
    add(l, days.semis, b, c, "Semifinal");
  } else if (g.stage === "Semifinal") {
    const semis = games.filter((x) => x.stage === "Semifinal");
    add(l, days.finals, loser(semis[0]), loser(semis[1]), "Bronze game");
    add(l, days.finals, winner(semis[0]), winner(semis[1]), "Final");
  } else close(l);
}
function close(l: League) {
  const { games, stats, season } = l.cup!;
  const of = (stage: CupGame["stage"]) => games.find((g) => g.stage === stage)!;
  const top = Object.entries(stats)
    .filter(([id]) => l.players[id] && l.players[id].position !== "G")
    .sort(([, a], [, b]) => b.g + b.a - a.g - a.a || b.g - a.g || a.gp - b.gp)[0];
  const best = top && {
    playerId: top[0],
    name: l.players[top[0]].name,
    nation: l.players[top[0]].nation,
    g: top[1].g,
    a: top[1].a,
  };
  const gold = winner(of("Final"));
  (l.cups ??= []).unshift({
    season,
    gold,
    silver: loser(of("Final")),
    bronze: winner(of("Bronze game")),
    best,
  });
  for (const [id, line] of Object.entries(stats))
    if (l.players[id]) (l.players[id].world ??= []).push({ ...line });
  tell(
    l,
    "Scouting",
    `${cupNations[gold].name} win the world juniors`,
    `They beat ${cupNations[loser(of("Final"))].name} in the final.` +
      (best
        ? ` Top scorer: ${best.name} (${best.nation}${l.players[best.playerId].clubId ? ", " + clubOf(l, l.players[best.playerId].clubId).short : ""}), ${best.g + best.a} points.`
        : ""),
    best?.playerId,
  );
}
