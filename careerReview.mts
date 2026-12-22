import type { League } from "./main";
export function intervalChanges(d: League) {
  const start = d.baseline,
    end = d.overview.simulationDate;
  if (!start || !end || start > end || !d.observedChanges) return [];
  const ids = new Set(
    [d.controlledTeam, d.overview.affiliate].filter((t) => t != null),
  );
  const alerts = d.observedChanges
    .filter((e) => ids.has(e.oldTeam) || ids.has(e.newTeam))
    .map((e) => {
      const candidates = d.players.filter(
        (p) =>
          p.playerId === e.playerId &&
          p.name === e.name &&
          p.team === e.newTeam,
      );
      return {
        id: JSON.stringify([
          "observed",
          start,
          end,
          e.playerId,
          e.name,
          e.field,
          e.before,
          e.after,
          e.oldTeam,
          e.newTeam,
        ]),
        text: [e.field, e.name, start + " → " + end].join(" · "),
        source:
          e.before +
          " → " +
          e.after +
          " · Observed interval, possibly a manual edit. Transaction unconfirmed.",
        p: candidates.length === 1 ? candidates[0] : undefined,
      };
    });
  return Array.from(new Map(alerts.map((a) => [a.id, a])).values());
}
type Item = {
  year: number | null;
  day: string | null;
  kind: string;
  points?: number;
  text: string;
};
export function timeline(items: Item[]) {
  const years = items
    .map((n) => n.year)
    .filter(
      (v): v is number =>
        v != null && Number.isInteger(v) && v >= 1900 && v <= 9999,
    );
  const ordered = Array.from(new Set(years)).sort((a, b) => b - a);
  return ordered.map((year, i) => {
    const rows = items.filter((n) => n.year === year);
    const samples = rows.filter((n) => n.points != null);
    const gap =
      ordered[i - 1] - year > 1 ? [year + 1, ordered[i - 1] - 1] : null;
    return {
      year,
      gap,
      samples: samples.length,
      high: samples.length ? Math.max(...samples.map((n) => n.points!)) : null,
      notes: rows.filter((n) => n.points == null),
    };
  });
}
