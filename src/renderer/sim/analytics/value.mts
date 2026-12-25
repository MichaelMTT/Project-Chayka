import { group } from "../franchise/core.mts";
import type { League, Player, SeasonLine } from "../franchise/types.mts";

/**
 * Goals and wins above replacement, estimated from what happened on the ice. No rating is read.
 * docs/PLAYER_VALUATION.md explains each part, its assumptions and what it was checked against.
 */
export const model = {
  version: "2",
  /** Share of an on-ice result one skater gets. Three forwards and two defenders add up to 1. */
  offence: { F: 0.24, D: 0.14 },
  defence: { F: 0.16, D: 0.26 },
  /** Part of the offence credit that follows a skater's own chances instead of the whole unit's */
  own: 0.3,
  /** Shots at which finishing counts for half, and shots against for a goalie */
  shots: 220,
  saves: 900,
  /** Even-strength minutes at which on-ice results count for half */
  minutes: 350,
  /** Net goals a two-minute penalty costs */
  penalty: 0.17,
  /** Goals a replacement player costs per 60 minutes, against an average one at the position */
  replacement: { F: -0.3, D: -0.18, G: -0.85 },
  /** Exponent that turns goals for and against into a win share */
  exponent: 2.05,
} as const;
type Kind = "F" | "D" | "G";
export const kindOf = (p: Player): Kind => {
  const g = group(p.position);
  return g === "G" || g === "D" ? g : "F";
};
export type Value = {
  id: string;
  kind: Kind;
  /** Goals above average by part. Goalies only have goaltending. */
  parts: {
    offence: number;
    defence: number;
    finishing: number;
    powerPlay: number;
    penaltyKill: number;
    penalties: number;
    goaltending: number;
  };
  /** Goals an average player is worth over a replacement in the same time */
  time: number;
  gar: number;
  war: number;
  /** One standard deviation of GAR */
  error: number;
  /** GAR per 60 minutes */
  rate: number;
};
type Base = {
  ev: number;
  own: Record<"F" | "D", number>;
  pp: number;
  pk: number;
  pim: Record<"F" | "D", number>;
  drawn: Record<"F" | "D", number>;
  finish: number;
  goalie: number;
  perWin: number;
  clubs: Map<string, { pp: number; pk: number }>;
};
const safe = (a: number, b: number) => (b > 0 ? a / b : 0);
const even = (s: SeasonLine) => Math.max(0, s.toi - s.ppToi - s.pkToi);
type Row = { p: Player; s: SeasonLine };

/** Averages of the league this season, which every player is compared with */
function base(rows: Row[]): Base {
  const sum = (list: Row[], f: (s: SeasonLine) => number) => list.reduce((n, r) => n + f(r.s), 0);
  const skaters = rows.filter((r) => kindOf(r.p) !== "G"),
    goalies = rows.filter((r) => kindOf(r.p) === "G");
  const of = (k: Kind) => skaters.filter((r) => kindOf(r.p) === k);
  const special = (list: Row[], keepers: Row[]) => {
    // Chances that did not come at even strength came on a power play or a penalty kill.
    const pp = sum(list, (s) => s.xg ?? s.g) - sum(list, (s) => s.onXgFor ?? 0) / 5;
    const pk = sum(keepers, (s) => s.xga ?? s.ga) - sum(list, (s) => s.onXgAgainst ?? 0) / 5;
    return {
      pp: safe(Math.max(0, pp), sum(list, (s) => s.ppToi) / 5),
      pk: safe(Math.max(0, pk), sum(list, (s) => s.pkToi) / 4),
    };
  };
  const clubs = new Map<string, { pp: number; pk: number }>();
  for (const id of new Set(rows.map((r) => r.s.clubId)))
    clubs.set(
      id,
      special(
        skaters.filter((r) => r.s.clubId === id),
        goalies.filter((r) => r.s.clubId === id),
      ),
    );
  const per = (k: "F" | "D", f: (s: SeasonLine) => number) =>
    safe(
      sum(of(k), f),
      sum(of(k), (s) => s.toi),
    );
  const games = sum(goalies, (s) => s.toi) / 3600;
  const goals = safe(
    sum(goalies, (s) => s.ga),
    games,
  );
  return {
    ev: safe(
      sum(skaters, (s) => s.onXgFor ?? 0),
      sum(skaters, even),
    ),
    own: { F: per("F", (s) => s.xg ?? 0), D: per("D", (s) => s.xg ?? 0) },
    ...special(skaters, goalies),
    pim: { F: per("F", (s) => s.pim), D: per("D", (s) => s.pim) },
    drawn: { F: per("F", (s) => s.drawn ?? 0), D: per("D", (s) => s.drawn ?? 0) },
    finish: safe(
      sum(skaters, (s) => s.g),
      sum(skaters, (s) => s.xg ?? 0),
    ),
    goalie: safe(
      sum(goalies, (s) => s.ga),
      sum(goalies, (s) => s.xga ?? 0),
    ),
    perWin: Math.max(1, (4 * goals) / model.exponent),
    clubs,
  };
}
function value({ p, s }: Row, b: Base): Value {
  const kind = kindOf(p),
    { shots, saves, minutes } = model;
  const parts = {
    offence: 0,
    defence: 0,
    finishing: 0,
    powerPlay: 0,
    penaltyKill: 0,
    penalties: 0,
    goaltending: 0,
  };
  let variance = 0;
  if (kind === "G") {
    const expected = (s.xga ?? 0) * (b.goalie || 1),
      trust = safe(s.sa, s.sa + saves);
    // Goals saved are what happened, so only half of the doubt about a small sample is taken off.
    parts.goaltending = (expected - s.ga) * (0.5 + trust / 2);
    variance = expected * 0.9 * (0.5 + trust / 2) ** 2;
  } else {
    const ev = even(s),
      trust = safe(ev, ev + minutes * 60);
    const cO = model.offence[kind],
      cD = model.defence[kind];
    const unit = cO * ((s.onXgFor ?? 0) - b.ev * ev);
    const own = cO * 2.2 * ((s.xg ?? 0) - b.own[kind] * s.toi);
    parts.offence = trust * ((1 - model.own) * unit + model.own * own);
    parts.defence = trust * cD * (b.ev * ev - (s.onXgAgainst ?? 0));
    const seen = safe(s.sog, s.sog + shots);
    parts.finishing = seen * (s.g - (s.xg ?? s.g) * (b.finish || 1));
    const club = b.clubs.get(s.clubId);
    if (club) {
      parts.powerPlay = ((club.pp - b.pp) * s.ppToi) / 5;
      parts.penaltyKill = ((b.pk - club.pk) * s.pkToi) / 4;
    }
    const taken = s.pim - b.pim[kind] * s.toi,
      drawn = (s.drawn ?? 0) - b.drawn[kind] * s.toi;
    parts.penalties = ((drawn - taken) / 2) * model.penalty;
    // An average chance is worth about 0.09 goals, so 11 of them make one expected goal.
    variance =
      trust ** 2 * 0.12 * (cO ** 2 * (s.onXgFor ?? 0) + cD ** 2 * (s.onXgAgainst ?? 0)) +
      seen ** 2 * (s.xg ?? s.g) +
      (0.25 * (Math.abs(parts.offence) + Math.abs(parts.defence))) ** 2;
  }
  const time = (-model.replacement[kind] * s.toi) / 3600;
  const gar = Object.values(parts).reduce((n, v) => n + v, 0) + time;
  return {
    id: p.id,
    kind,
    parts,
    time,
    gar,
    war: gar / b.perWin,
    error: Math.sqrt(variance),
    rate: safe(gar * 3600, s.toi),
  };
}
/** The value of every player with a line in one season's statistics */
export function valuesOf(players: Record<string, Player>, stats: Record<string, SeasonLine>) {
  const rows = Object.entries(stats).flatMap(([id, s]): Row[] =>
    players[id] && s.toi > 0 ? [{ p: players[id], s }] : [],
  );
  const b = base(rows);
  return { perWin: b.perWin, values: new Map(rows.map((r) => [r.p.id, value(r, b)])) };
}
let last: { stats: unknown; out: ReturnType<typeof valuesOf> } | undefined;
/** The same for the current season, worked out once until the statistics change */
export function leagueValues(l: League) {
  if (last?.stats !== l.stats) last = { stats: l.stats, out: valuesOf(l.players, l.stats) };
  return last!.out;
}
