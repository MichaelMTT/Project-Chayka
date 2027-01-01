import { czechELJ } from "./czechELJ.mts";
import type { Entry } from "./hockeyWorld.mts";
import type { League } from "./types.mts";

/*
 * Which outside leagues a career loads, and how deep. The NHL, the AHL and the draft's own prospect
 * leagues are always there. The outside leagues are worked out from the folder when they are looked at,
 * so a choice never changes a result and can be made again at any time.
 */

/** Full has named players and their statistics. Results has the table and scores only. */
export type Depth = "full" | "results" | "off";
/** League ids with their depth. What is not in it is off. A career without one loads everything. */
export type Database = Record<string, Exclude<Depth, "off">>;
export const depths = ["off", "results", "full"] as const;
export const depthNames: Record<Depth, string> = {
  off: "Off",
  results: "Results only",
  full: "Full",
};

const listed = (e: Entry) => e.teams.reduce((n, t) => n + (t.players ?? 0), 0);
/** A league without named players has nothing more to show than its results. */
export const deepest = (e: Entry): Depth => (listed(e) ? "full" : "results");
export function depthOf(e: Entry, data: Database | undefined): Depth {
  const chosen = data ? (Object.hasOwn(data, e.id) ? data[e.id] : "off") : "full";
  return chosen === "full" ? deepest(e) : chosen;
}
export function withDepth(
  list: Entry[],
  data: Database | undefined,
  ids: Iterable<string>,
  depth: Depth,
): Database {
  const change = new Set(ids);
  return Object.fromEntries(
    list.flatMap((e) => {
      const d = change.has(e.id) ? depth : depthOf(e, data);
      return d === "off" ? [] : [[e.id, d === "full" ? deepest(e) : d]];
    }),
  ) as Database;
}

export const sizes = ["Minimal", "Small", "Medium", "Large"] as const;
export type Size = (typeof sizes)[number] | "Custom";
export const sizeText: Record<Size, string> = {
  Minimal: "NHL and AHL only",
  Small: "Adds full junior and college leagues",
  Medium: "Also the professional leagues, and results from the rest",
  Large: "Every league in your folder, as deep as it goes",
  Custom: "Your own choice of leagues",
};
const young = ["Junior", "College"];
/** Large is left open, so it also takes in leagues a later folder adds. */
export function preset(list: Entry[], size: (typeof sizes)[number]): Database | undefined {
  if (size === "Large") return;
  const depth = (e: Entry): Depth =>
    size === "Minimal"
      ? "off"
      : young.includes(e.group)
        ? "full"
        : size === "Small"
          ? "off"
          : e.group === "Professional"
            ? "full"
            : "results";
  let out: Database = {};
  for (const e of list) out = { ...out, ...withDepth([e], {}, [e.id], depth(e)) };
  return out;
}
export function sizeOf(list: Entry[], data: Database | undefined): Size {
  if (!data) return "Large";
  const same = (other: Database | undefined) =>
    list.every((e) => depthOf(e, data) === depthOf(e, other));
  return sizes.find((s) => same(preset(list, s))) ?? "Custom";
}

/** Games in a full season of one league */
export const gamesIn = (e: Entry) => {
  const n = e.teams.length;
  if (e.name === czechELJ && n === 16) return 51 * 8;
  return n < 2 ? 0 : ((e.field?.simulatedGames ?? 2 * (n - 1)) * n) / 2;
};
export function totals(list: Entry[], data: Database | undefined) {
  const sum = { leagues: 0, full: 0, countries: new Set<string>(), teams: 0, players: 0, games: 0 };
  for (const e of list) {
    const d = depthOf(e, data);
    if (d === "off") continue;
    sum.leagues++;
    sum.countries.add(e.country);
    sum.teams += e.teams.length;
    sum.games += gamesIn(e);
    if (d === "full") {
      sum.full++;
      sum.players += listed(e);
    }
  }
  return { ...sum, countries: sum.countries.size };
}
/** The leagues a career loads. Names are left out where only results were asked for. */
export const loaded = (list: Entry[], l: Pick<League, "database">): Entry[] =>
  l.database
    ? list.flatMap((e) => {
        const d = depthOf(e, l.database);
        if (d === "off") return [];
        if (d === "full" || !listed(e)) return [e];
        return [
          {
            ...e,
            trimmed: true as const,
            coverage: "Results only, as chosen",
            teams: e.teams.map((t) => ({ ...t, players: 0 })),
            field: e.field && {
              ...e.field,
              clubs: e.field.clubs.map((c) => ({ ...c, players: [] })),
            },
          },
        ];
      })
    : list;
export const validDatabase = (v: unknown): v is Database =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.keys(v).length <= 500 &&
  Object.entries(v).every(([k, d]) => k.length <= 120 && (d === "full" || d === "results"));
