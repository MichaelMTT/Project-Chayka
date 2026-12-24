import { useMemo, useState } from "react";
import type { Props } from "../types";
import { depth, groups } from "../models/rosterModel.mjs";
export function ClubDepth({ d, open }: Props) {
  const rows = useMemo(() => depth(d), [d]);
  const [filters, set] = useState<Record<string, string>>({});
  const [sort, order] = useState("Overall");
  const tagged = rows.map(({ p, group }) => ({
    p,
    group,
    tags: {
      Position: p.position || "Unknown",
      Hand: p.bio.hand || "Unknown",
      Health: p.injury ? "Injured" : "No injury recorded",
      Contract:
        p.statusCode === 1
          ? "Unsigned"
          : p.statusCode !== 0 || !(p.term > 0)
            ? "Unknown"
            : p.term === 1
              ? "Expiring"
              : "Multi-year",
    },
  }));
  const shown = tagged
    .filter((r) =>
      Object.entries(r.tags).every(([k, v]) => !filters[k] || filters[k] === v),
    )
    .sort(({ p: a }, { p: b }) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : sort === "Salary"
          ? (b.salary || 0) - (a.salary || 0)
          : (sort === "Position" ? a.position.localeCompare(b.position) : 0) ||
            (b.bio.overall ?? 0) - (a.bio.overall ?? 0),
    );
  return (
    <details className="clubTools">
      <summary>Organization depth · {rows.length} records</summary>
      <p>
        Saved roster · {shown.length} of {rows.length} organization records from{" "}
        {d.players.length} imported. Loans, conflicting IDs and unconfirmed
        assignments stay unresolved.
      </p>
      <p>
        {d.overview.affiliate == null
          ? "No verified affiliate"
          : "Affiliate · " +
            (d.teams[d.overview.affiliate] ?? d.overview.affiliate)}
      </p>
      <div className="clubFields">
        {Object.keys(tagged[0]?.tags ?? {}).map((k) => (
          <label key={k}>
            {k}
            <select
              value={filters[k] || ""}
              onChange={(e) => set({ ...filters, [k]: e.target.value })}
            >
              <option value="">All</option>
              {Array.from(
                new Set(tagged.map((r) => r.tags[k as keyof typeof r.tags])),
              ).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Sort by
          <select value={sort} onChange={(e) => order(e.target.value)}>
            {["Overall", "Name", "Position", "Salary"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button onClick={() => set({})}>Clear filters</button>
      </div>
      {groups.map((g) => {
        const items = shown.filter((r) => r.group === g);
        return (
          <details key={g}>
            <summary>
              {g} · {items.length} / {rows.filter((r) => r.group === g).length}
            </summary>
            {items.length ? (
              items.map(({ p, tags }) => (
                <button
                  className="clubRow"
                  key={p.offset}
                  onClick={() => open(p)}
                >
                  <strong>
                    {p.name || "Unnamed"} · {p.position} · {tags.Hand}
                  </strong>
                  <span>
                    {p.bio.overall ?? "—"} OVR · {tags.Health} · {tags.Contract}{" "}
                    ·{" "}
                    {p.salary > 0
                      ? "$" + p.salary.toLocaleString("en-US")
                      : "—"}
                  </span>
                </button>
              ))
            ) : (
              <p>No matching records.</p>
            )}
          </details>
        );
      })}
    </details>
  );
}
