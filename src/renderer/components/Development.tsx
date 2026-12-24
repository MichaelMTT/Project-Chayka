import { useState } from "react";
import type { League, Player } from "../types";
import { useSort } from "./SortHeading";

export function Development({ d }: { d: League }) {
  const [club, setClub] = useState(String(d.controlledTeam ?? "")),
    [field, setField] = useState(""),
    [direction, setDirection] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0);
  const report = d.progression;
  if (!report || !d.baseline)
    return (
      <section className="guide">
        <h2>Development</h2>
        <p>
          Save this franchise again in the same slot, then reload results. Blue
          Line compares consecutive imports for the same controlled team and
          slot.
        </p>
      </section>
    );
  const players = new Map(d.players.map((p) => [p.playerId, p]));
  const fields = [...new Set(report.deltas.map((r) => r.field))].sort();
  const filtered = report.deltas
    .flatMap((r) => {
      const p = players.get(r.playerId);
      const change = r.after - r.before;
      if (
        !p ||
        (club && String(p.team) !== club) ||
        (field && field !== r.field) ||
        (direction && Math.sign(change) !== Number(direction)) ||
        !p.name.toLowerCase().includes(query.trim().toLowerCase())
      )
        return [];
      return [{ ...r, change, p }];
    })
    .sort(
      (a, b) =>
        Math.abs(b.change) - Math.abs(a.change) ||
        a.p.name.localeCompare(b.p.name),
    );
  const size = 40;
  const last = Math.max(0, Math.ceil(filtered.length / size) - 1);
  return (
    <section className="guide">
      <h2>Development</h2>
      <p>
        {d.slot} · {d.baseline} → {d.overview.simulationDate} ·{" "}
        {report.compared} matched players · {report.unmatched} unmatched
      </p>
      <p>
        These changes can include manual edits. A reused slot can compare
        different careers. Teams reflect the latest import.
      </p>
      <div className="tools" onChange={() => setPage(0)}>
        <select
          aria-label="Development club"
          value={club}
          onChange={(e) => setClub(e.target.value)}
        >
          <option value="">All teams</option>
          {Object.entries(d.teams)
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </select>
        <select
          aria-label="Rating"
          value={field}
          onChange={(e) => setField(e.target.value)}
        >
          <option value="">All ratings</option>
          {fields.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <select
          aria-label="Direction"
          value={direction}
          onChange={(e) => setDirection(e.target.value)}
        >
          <option value="">All changes</option>
          <option value="1">Increased</option>
          <option value="-1">Decreased</option>
        </select>
        <input
          type="search"
          aria-label="Find player"
          placeholder="Find player"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <p role="status">
        {filtered.length} changes across{" "}
        {new Set(filtered.map((r) => r.playerId)).size} players
      </p>
      {filtered.length > 0 && <Deltas d={d} rows={filtered} page={page} size={size} />}
      {last > 0 && (
        <div className="tools">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          Page {page + 1} of {last + 1}
          <button disabled={page >= last} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}
type Delta = { p: Player; playerId: number; field: string; before: number; after: number; change: number };
function Deltas({ d, rows: all, page, size }: { d: League; rows: Delta[]; page: number; size: number }) {
  const { rows, headings } = useSort(all, [
    { key: "name", label: "Player", value: (r) => r.p.name },
    { key: "club", label: "Club", value: (r) => d.teams[r.p.team] },
    { key: "field", label: "Rating", value: (r) => r.field },
    { key: "before", label: "Before", value: (r) => r.before },
    { key: "after", label: "Now", value: (r) => r.after },
    { key: "change", label: "Change", value: (r) => r.change },
  ]);
  return <div className="sheet"><table><thead><tr>{headings}</tr></thead><tbody>
    {rows.slice(page * size, (page + 1) * size).map((r) => <tr key={r.playerId + "-" + r.field}>
      <td>{r.p.name}</td><td>{d.teams[r.p.team] ?? "Unassigned"}</td><td>{r.field}</td><td>{r.before}</td><td>{r.after}</td>
      <td><b>{r.change > 0 ? "+" : ""}{r.change}</b></td>
    </tr>)}
  </tbody></table></div>;
}
