import type { League } from "../types";
export function intervalChanges(d: League) {
  const start = d.baseline,
    end = d.overview.simulationDate;
  if (!start || !end || start > end || !d.observedChanges) return [];
  const ids = new Set(
    [d.controlledTeam, d.overview.affiliate].filter((t) => t != null),
  );
  const byId = new Map<number, (typeof d.players)[number] | null>();
  for (const p of d.players)
    if (Number.isSafeInteger(p.playerId) && p.playerId > 0)
      byId.set(p.playerId, byId.has(p.playerId) ? null : p);
  const alerts = d.observedChanges
    .filter((e) => ids.has(e.oldTeam) || ids.has(e.newTeam))
    .map((e) => {
      const player = byId.get(e.playerId);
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
        p:
          player && player.name === e.name && player.team === e.newTeam
            ? player
            : undefined,
        field: e.field,
        detail: [
          e.name,
          e.playerId > 0 ? "#" + e.playerId : "ID unavailable",
          e.field,
          e.before + " → " + e.after,
          start + " → " + end,
        ].join(" · "),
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
      notes: rows.filter(
        (n) => n.points == null && n.kind !== "Observed change",
      ),
      changes: rows.filter((n) => n.kind === "Observed change"),
    };
  });
}

export function unrecorded(
  d: League,
  items: Item[],
  interval = intervalChanges(d),
) {
  const existing = new Set(
    items.filter((n) => n.kind === "Observed change").map((n) => n.text),
  );
  return Array.from(new Set(interval.map((a) => a.detail)))
    .filter((text) => !existing.has(text))
    .map((text) => ({
      kind: "Observed change",
      year: d.overview.year,
      day: d.overview.simulationDate,
      text,
      done: false,
    }));
}
