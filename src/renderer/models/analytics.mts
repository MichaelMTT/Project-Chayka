import type { League } from "../types";
import type { Stat } from "../types";
export function ratio(a: number | null, b: number | null) {
  return a != null &&
    Number.isFinite(a) &&
    b != null &&
    b > 0 &&
    Number.isFinite(b)
    ? a / b
    : null;
}
export function rates(s: Stat): Stat {
  const v = s.values;
  const hours = v.toi == null ? null : v.toi / 3600;
  return {
    ...s,
    values: {
      ...v,
      ...(s.goalie
        ? {
            save_pct: ratio(v.saves, v.shots_against),
            saves_pg: ratio(v.saves, v.gp),
          }
        : {
            points_pg: ratio(v.points, v.gp),
            goals_pg: ratio(v.goals, v.gp),
            points_60: ratio(v.points, hours),
            goals_60: ratio(v.goals, hours),
            shots_60: ratio(v.shots, hours),
            hits_60: ratio(v.hits, hours),
            blocks_60: ratio(v.blocks, hours),
            fo_pct: ratio(v.fo_won, v.fo_taken),
            net_takeaways: v.takeaways == null || v.giveaways == null ? null : v.takeaways - v.giveaways,
          }),
    },
  };
}
export function percentile(values: (number | null)[], x: number | null) {
  const sample = values.filter(
    (v): v is number => v != null && Number.isFinite(v),
  );
  return [
    x == null || !sample.length
      ? null
      : Math.round(
          (100 *
            sample.reduce((n, v) => n + (v < x ? 1 : v === x ? 0.5 : 0), 0)) /
            sample.length,
        ),
    sample.length,
  ] as const;
}
export function cell(x: unknown) {
  const s = String(x ?? "");
  return (
    '"' +
    (typeof x === "string" && /^[\s\uFEFF]*[=+@-]/.test(s) ? "'" : "") +
    s.replaceAll('"', '""') +
    '"'
  );
}
export function schedule(
  games: League["overview"]["season"]["games"],
  team: number | null,
  day: string | null,
  pre: boolean,
) {
  return !day || team == null
    ? []
    : games
        .filter(
          (g) =>
            g.day &&
            g.day >= day &&
            g.teams.includes(team) &&
            !g.result &&
            g.preseason === pre,
        )
        .sort((a, b) => a.day.localeCompare(b.day));
}
