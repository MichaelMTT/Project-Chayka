import { ageOf, clamp, group, quality } from "./core.mts";
import { trait } from "./form.mts";
import { natureOf } from "./morale.mts";
import { outcome, pointsOf } from "./eras.mts";
import { promiseKinds, trust } from "./promises.mts";
import type { League, Player, PromiseKind } from "./types.mts";

/**
 * What a player looks for in a contract, and how the agent negotiates. Both are fixed for each player,
 * invented and not saved. The sizes are our own design. See docs/CONTRACTS.md.
 */
export type Want = "money" | "term" | "role" | "winning" | "home" | "security";
export const wantText: Record<Want, string> = {
  money: "Money",
  term: "The right term",
  role: "A big role",
  winning: "Winning",
  home: "Playing at home",
  security: "Security",
};
const all: Want[] = ["money", "term", "role", "winning", "home", "security"];
const byNature: Partial<Record<ReturnType<typeof natureOf>, Want>> = {
  Ambitious: "role",
  Competitive: "winning",
  Loyal: "home",
};
/** How much each of them counts, the first one most */
const weights = [1, 0.7, 0.45] as const;
/** The two or three things that count for this player, the most important first */
export function wantsOf(l: League, p: Player): { want: Want; weight: number }[] {
  const age = ageOf(l, p),
    nature = byNature[natureOf(p)];
  const list = all
    .filter((w) => w !== "home" || p.home)
    .map((want, i) => {
      let score = trait(p.id, 100 + i) + (want === nature ? 0.5 : 0);
      // A last chance at a championship, or at a long contract, matters more with the years.
      if (want === "winning" && age >= 31) score += 0.35;
      if (want === "security" && age >= 30) score += 0.2;
      if (want === "role" && age < 25) score += 0.25;
      return { want, score };
    })
    .sort((a, b) => b.score - a.score || a.want.localeCompare(b.want));
  return list
    .slice(0, 2 + Number(list[2].score > 0.72))
    .map(({ want }, i) => ({ want, weight: weights[i] }));
}
export const weightOf = (list: ReturnType<typeof wantsOf>, want: Want) =>
  list.find((w) => w.want === want)?.weight ?? 0;

type Style = {
  about: string;
  /** How far the first demand lies over the least the player would take */
  opens: readonly [from: number, spread: number];
  /** Share of that distance given up for a better offer */
  gives: number;
  rounds: readonly [from: number, spread: number];
};
export const styles = {
  Straightforward: {
    about: "Asks for close to what the player wants, and hardly moves.",
    opens: [0.015, 0.025],
    gives: 0.3,
    rounds: [3, 1],
  },
  "Hard bargainer": {
    about: "Opens high, and expects to meet you on the way.",
    opens: [0.14, 0.08],
    gives: 0.45,
    rounds: [5, 1],
  },
  Impatient: {
    about: "Wants this settled quickly, and ends negotiations early.",
    opens: [0.05, 0.04],
    gives: 0.35,
    rounds: [2, 1],
  },
  Patient: {
    about: "Moves slowly, and has time to hear from other clubs.",
    opens: [0.08, 0.05],
    gives: 0.2,
    rounds: [5, 2],
  },
} as const satisfies Record<string, Style>;
export type AgentStyle = keyof typeof styles;
export const agentOf = (p: Player): AgentStyle => {
  const v = trait(p.id, 44);
  return v < 0.36
    ? "Straightforward"
    : v < 0.56
      ? "Hard bargainer"
      : v < 0.76
        ? "Impatient"
        : "Patient";
};

const tables = new WeakMap<League, { key: string; map: Map<string, number> }>();
/**
 * Where clubs stand, from 0 for the best to 1 for the worst: this season once everyone has played 15
 * games, else last season. Before the first one it follows from the club's plan.
 */
function placeOf(l: League, clubId: string) {
  const key = `${l.season} ${l.date} ${l.phase}`;
  let table = tables.get(l);
  if (table?.key !== key) tables.set(l, (table = { key, map: places(l) }));
  return table!.map.get(clubId) ?? 0.5;
}
function places(l: League) {
  const now = new Map(l.clubs.map((c) => [c.id, { gp: 0, pts: 0 }]));
  for (const g of l.schedule) {
    if (!g.result || g.series) continue;
    const [h, a] = g.result.score,
      { finish } = g.result;
    for (const [id, x, y] of [
      [g.home, h, a],
      [g.away, a, h],
    ] as const) {
      const row = now.get(id)!;
      row.gp++;
      row.pts += pointsOf[outcome(l.config, x, y, finish)];
    }
  }
  const ranked = [...now].every(([, r]) => r.gp >= Math.min(15, l.config.games))
    ? [...now].map(([id, r]) => [id, r.pts] as const)
    : l.history[0]?.standings.map((r) => [r.clubId, r.pts] as const);
  if (!ranked)
    return new Map(
      l.clubs.map((c) => [c.id, { Contending: 0.15, Building: 0.5, Rebuilding: 0.85 }[c.plan]]),
    );
  const order = [...ranked].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return new Map(order.map(([id], i) => [id, i / Math.max(1, order.length - 1)]));
}
const top = { C: 2, W: 4, D: 2, G: 1 } as const;
const dressed = { C: 4, W: 8, D: 6, G: 2 } as const;
/** How many players of the club at this position are better */
function ahead(l: League, p: Player, clubId: string) {
  const kind = group(p.position),
    own = quality(p);
  let n = 0;
  for (const id in l.players) {
    const q = l.players[id];
    if (
      q !== p &&
      q.id !== p.id &&
      q.clubId === clubId &&
      q.status === "club" &&
      group(q.position) === kind &&
      quality(q) > own
    )
      n++;
  }
  return n;
}
/** What the club itself does to the price, as shares of it. Below 0 the player would sign for less. */
export function appeal(l: League, p: Player, clubId: string): { label: string; by: number }[] {
  const out: { label: string; by: number }[] = [];
  const list = wantsOf(l, p);
  const winning = weightOf(list, "winning");
  if (winning) {
    const by = (placeOf(l, clubId) - 0.5) * 0.24 * winning;
    out.push({ label: by < 0 ? "Wants to win, and you do" : "Wants to win, and you lose", by });
  }
  const role = weightOf(list, "role");
  if (role) {
    const kind = group(p.position),
      n = ahead(l, p, clubId);
    if (n < top[kind]) out.push({ label: "Would have a big role", by: -0.1 * role });
    else if (n >= dressed[kind]) out.push({ label: "Would hardly play", by: 0.12 * role });
    else
      out.push({
        label: "Wants a bigger role than you have",
        by: 0.06 * role * clamp((n - top[kind] + 1) / (dressed[kind] - top[kind]), 0, 1),
      });
  }
  const home = weightOf(list, "home");
  if (p.home === clubId)
    // How much home counts differs between players, also among those who do not put it first.
    out.push({ label: "Hometown discount", by: -0.05 * (0.5 + trait(p.id, 33)) - 0.09 * home });
  else if (home) out.push({ label: "Would rather play at home", by: 0.05 * home });
  if (weightOf(list, "money"))
    out.push({ label: "Money comes first", by: 0.04 * weightOf(list, "money") });
  if (weightOf(list, "security"))
    out.push({ label: "Takes less for security", by: -0.04 * weightOf(list, "security") });
  return out;
}
/** What a promise is worth to someone who puts that first, as a share of the salary */
const promiseValue: Record<PromiseKind, number> = {
  line: 0.07,
  minutes: 0.06,
  powerPlay: 0.05,
  penaltyKill: 0.03,
  starts: 0.07,
  playoffs: 0.07,
};
/**
 * How much each promise by this club takes off the price. Only what the player wants counts, half as
 * much when it would come true anyway, and less from a club that broke promises.
 */
export function promiseWorth(l: League, p: Player, clubId: string) {
  const list = wantsOf(l, p),
    believed = trust(l, clubId),
    leads = ahead(l, p, clubId) < top[group(p.position)],
    wins = placeOf(l, clubId) < 0.3;
  const out: Partial<Record<PromiseKind, number>> = {};
  for (const kind of promiseKinds(p)) {
    const playoffs = kind === "playoffs",
      weight = weightOf(list, playoffs ? "winning" : "role");
    if (weight)
      out[kind] = promiseValue[kind] * weight * believed * ((playoffs ? wins : leads) ? 0.5 : 1);
  }
  return out;
}
/** Years on top of the usual wish. Most of those who care about term want a long contract. */
export function termShift(l: League, p: Player) {
  const list = wantsOf(l, p);
  return (
    (weightOf(list, "term") ? (trait(p.id, 110) < 0.55 ? 2 : -2) : 0) +
    Number(weightOf(list, "security") > 0.5)
  );
}
/** What a year too many or too few costs, and how much a clause counts */
export function leaning(l: League, p: Player) {
  const list = wantsOf(l, p);
  return {
    term: 0.022 + 0.026 * weightOf(list, "term") - 0.008 * weightOf(list, "money"),
    clause: 1 + 1.2 * weightOf(list, "security") - 0.4 * weightOf(list, "money"),
  };
}
