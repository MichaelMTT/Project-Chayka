import type { CSSProperties } from "react";

export type CompareRow = { label: string; away: number | null; home: number | null; show?: (n: number) => string; low?: boolean; notes?: [string | null, string | null] };

/** Two clubs measured against each other, away on the left and home on the right. */
export function Compare({ rows }: { rows: CompareRow[] }) {
  return <div className="compare">{rows.map(({ label, away, home, show = String, low, notes }) => {
    const most = Math.max(away ?? 0, home ?? 0) || 1;
    const better = away === null || home === null || away === home ? null : (away > home) !== !!low ? "away" : "home";
    return <div key={label} className="compare-row" data-better={better ?? undefined}>
      <b>{away === null ? "—" : show(away)}{notes?.[0] && <small>{notes[0]}</small>}</b>
      <span>{label}</span>
      <b>{home === null ? "—" : show(home)}{notes?.[1] && <small>{notes[1]}</small>}</b>
      <i style={{ "--share": (away ?? 0) / most } as CSSProperties} /><i style={{ "--share": (home ?? 0) / most } as CSSProperties} />
    </div>;
  })}</div>;
}
