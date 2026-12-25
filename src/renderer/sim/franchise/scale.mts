import type { Position } from "../engine/contract.mts";

/**
 * What counts as good in Project Chayka. Every number here is quality, not the rating people see.
 * engine/curve.mts turns one into the other. Lineups, salaries, growth, draft classes and the import from
 * NHL 27 all depend on the same scale, so a change here has to be measured as a whole:
 * docs/SIMULATION_REALISM.md. The match engine has its own curves, and season.mts still has the
 * limits at which unsigned players stop.
 */

/** Overall at which a player counts as something. The same steps are used for every decision. */
export const rated = {
  /** Worth keeping the rights to, against a free agent */
  replacement: 71,
  /** A club would notice losing him */
  useful: 74,
  /** Plays every night */
  regular: 76,
  /** Makes news, and expects to be paid like it */
  good: 78,
  /** Can ask for a no-trade clause */
  leading: 81,
  /** His trades and requests are league news */
  star: 83,
} as const;
/** Overall from which each colour of a rating is used on the pages, best first */
export const bands = [88, 81, 70, 60] as const;

/**
 * Overall by place in the lineup, and how much clubs differ there. First-line players and starters
 * vary most and depth players are close to each other, as on NHL 27 rosters.
 */
export const lineup: [Position[], [number, number][]][] = [
  [
    ["C"],
    [
      [87, 4.5],
      [82.7, 3],
      [78.9, 1.8],
      [76.3, 1.5],
    ],
  ],
  [
    ["LW"],
    [
      [84.5, 4],
      [80.2, 2.4],
      [77.2, 1.5],
      [75.4, 1.2],
    ],
  ],
  [
    ["RW"],
    [
      [84.5, 4],
      [80.2, 2.4],
      [77.2, 1.5],
      [75.4, 1.2],
    ],
  ],
  [
    ["LD"],
    [
      [84.5, 3.2],
      [80, 1.6],
      [77, 1.5],
    ],
  ],
  [
    ["RD"],
    [
      [84.5, 3.2],
      [80, 1.6],
      [77, 1.5],
    ],
  ],
  [
    ["G"],
    [
      [84.5, 3.2],
      [79, 1.9],
    ],
  ],
  [["C"], [[75, 1.4]]],
  [["LW"], [[74.5, 1.2]]],
  [["LD"], [[74.5, 1.6]]],
];
/** The rest of a new league, as average and spread */
export const depth = { minors: [69.5, 2.7], free: [69, 2.6], best: 96 } as const;

/** Share of the cap a player is worth: base + top * ((overall - from) / span) ** power */
export const pay = { base: 0.0082, top: 0.132, from: 70, span: 22, power: 2.2 } as const;
/** Years a player asks for, by overall */
export const wishYears = (ovr: number) =>
  ovr >= 87 ? 8 : ovr >= 84 ? 7 : ovr >= 80 ? 5 : ovr >= 76 ? 3 : 2;

/** Ceilings and growth */
export const growth = {
  /** No ceiling goes higher */
  most: 97,
  /** A player at `full` has a tenth of the usual room left to grow, `span` below it all of it */
  full: 92,
  span: 14,
  /** Late bloomers: ceilings below `from` may jump, up to `to` */
  bloomFrom: 70,
  bloomTo: 86,
} as const;
/** A draft class from first to last, where rank runs from 0 to 1 */
export const draft = {
  /** Overall at 18: now - rank * drop */
  now: 66,
  drop: 16,
  /** Ceiling: base + top * exp(-fall * rank). Later reviews lower it, on average by almost 4. */
  base: 65,
  top: 31,
  fall: 6.3,
  luck: 3.5,
} as const;
/** Positions in a draft class. Fewer defenders and goalies reach their ceiling than rosters need. */
export const classMix = "C C C C C LW LW LW LW RW RW RW RW LD LD LD LD RD RD RD RD G G G".split(
  " ",
) as Position[];
/** Ceilings at which clubs sign a prospect, keep one in the minors, or bring one in at 18 */
export const prospect = { sign: 68, keep: 73, early: 84 } as const;

/** Abilities a player of this overall usually has: (overall - from) * each, and their level */
export const gifts = { from: 76, each: 0.31, tierFrom: 77, tierEach: 0.11 } as const;
/** Points a game expected before a season is played: (overall - from) / span */
export const scoring = { from: 68, span: 24 } as const;

/**
 * NHL 27 rates its regulars higher and closer together than Project Chayka does. An overall of `from`
 * there is `to` here, and each point above or below counts `up` or `down`.
 */
export const imported = {
  skater: { from: 83.5, to: 78.6, up: 1.4, down: 0.85 },
  goalie: { from: 83, to: 81, up: 1.1, down: 0.85 },
} as const;
