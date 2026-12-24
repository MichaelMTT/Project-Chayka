import { scoutView } from "../models/feedback.mjs";
import { ScoutBoard } from "./ScoutBoard";
import { useMemo, useState } from "react";
import { matches } from "../models/format";
import type { Props } from "../types";
import { years, pool, ageOn } from "../models/scoutModel.mjs";
export function Scouting({ d, open }: Props) {
  const options = useMemo(() => years(d.players), [d]);
  const [year, choose] = useState(options[0] ?? d.overview.year ?? 2027),
    [filters, set] = useState<Record<string, string>>({}),
    [query, search] = useState(""),
    [sort, order] = useState("Name"),
    [reveal, toggle] = useState(false),
    [limit, show] = useState(30);
  const players = useMemo(
    () => scoutView(pool(d.players, year), reveal),
    [d, year, reveal],
  );
  const see: Props["open"] = (p) => {
    if (
      !reveal &&
      !window.confirm(
        "The full profile shows stored ratings and potential. Open it?",
      )
    )
      return;
    const original = d.players.find((x) => x.offset === p.offset);
    if (original) open(original);
  };
  const tagged = useMemo(
    () =>
      players.map((p) => ({
        p,
        tags: {
          Position: p.position || "Unknown",
          Country: p.bio.nationality || "Unknown",
          Potential: p.bio.potential || "Unknown",
          Hand: p.bio.hand || "Unknown",
          Age: String(ageOn(p, d.overview.simulationDate) ?? "Unknown"),
        },
      })),
    [players, d],
  );
  const visible = tagged.filter(
    ({ p, tags }) =>
      matches(p.name, query) &&
      Object.entries(tags).every(([k, v]) => !filters[k] || filters[k] === v),
  );
  if (sort === "Name") visible.sort((a, b) => a.p.name.localeCompare(b.p.name));
  return (
    <details className="clubTools scouting">
      <summary>Scouting centre · {options.length} imported classes</summary>
      <p>
        Game values · Age on {d.overview.simulationDate || "unknown date"}.
        Ratings and potential are hidden by default. Personal notes and rankings
        stay local.
      </p>
      <div className="clubFields">
        <label>
          <input
            type="checkbox"
            checked={reveal}
            onChange={(e) => {
              toggle(e.target.checked);
              set({ ...filters, Potential: "" });
              order("Name");
              show(30);
            }}
          />
          Reveal saved ratings and potential
        </label>
        <label>
          Draft year
          <select
            value={year}
            onChange={(e) => {
              choose(+e.target.value);
              set({});
              search("");
              show(30);
            }}
          >
            {Array.from(
              new Set([
                ...options,
                year,
                ...(d.overview.year
                  ? [
                      d.overview.year,
                      d.overview.year + 1,
                      d.overview.year + 2,
                      d.overview.year + 3,
                    ]
                  : []),
              ]),
            )
              .sort()
              .map((y) => (
                <option key={y}>{y}</option>
              ))}
          </select>
        </label>
        <label>
          Find prospect
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {Object.keys(tagged[0]?.tags ?? {})
          .filter((k) => reveal || k !== "Potential")
          .map((k) => (
            <label key={k}>
              {k}
              <select
                value={filters[k] || ""}
                onChange={(e) => set({ ...filters, [k]: e.target.value })}
              >
                <option value="">All</option>
                {Array.from(
                  new Set(
                    tagged.map((row) => row.tags[k as keyof typeof row.tags]),
                  ),
                )
                  .sort()
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </label>
          ))}
        <label>
          Sort prospects
          <select value={sort} onChange={(e) => order(e.target.value)}>
            {reveal && <option>Overall</option>}
            <option>Name</option>
          </select>
        </label>
        <button
          onClick={() => {
            set({});
            search("");
          }}
        >
          Clear search and filters
        </button>
      </div>
      <ScoutBoard
        key={year}
        d={d}
        open={see}
        reveal={reveal}
        year={year}
        players={players}
        visible={visible.map((r) => r.p)}
      />
      <p role="status">
        {players.length
          ? visible.length + " matches of " + players.length
          : "No imported prospects for this class."}
      </p>
      {visible.slice(0, limit).map(({ p, tags }) => (
        <div key={p.offset} className="clubFields">
          <button onClick={() => see(p)}>
            {p.name} · {p.position}
            {reveal && <> · {p.bio.overall ?? "—"} OVR</>}
          </button>
          <span>
            {tags.Country} · {tags.Hand} · Age {tags.Age}
            {reveal && " · " + tags.Potential}
          </span>
        </div>
      ))}
      {visible.length > limit && (
        <button onClick={() => show(limit + 30)}>Show 30 more</button>
      )}
    </details>
  );
}
