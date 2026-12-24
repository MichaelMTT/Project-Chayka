import { useState } from "react";
import type { League } from "../types";
import { useSort } from "./SortHeading";

export function ChangeLog({ d }: { d: League }) {
  const [club, setClub] = useState(String(d.controlledTeam ?? ""));
  const [query, search] = useState("");
  const [field, filter] = useState("");
  const [limit, show] = useState(50);
  const events = d.observedChanges;
  const label = (id: number) =>
    d.teams[id] ?? (id < 0 ? "Unassigned" : "Club " + id);
  const visible = (events ?? []).filter(
    (e) =>
      (!club || [e.oldTeam, e.newTeam].includes(Number(club))) &&
      (!field || e.field === field) &&
      e.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const { rows, headings } = useSort(visible, [
    { key: "name", label: "Player", value: (e) => e.name },
    { key: "team", label: "Current team", value: (e) => label(e.newTeam) },
    { key: "field", label: "Change", value: (e) => e.field },
    { key: "before", label: "Before", value: (e) => e.before },
    { key: "after", label: "After", value: (e) => e.after },
  ]);
  if (!events || !d.baseline)
    return (
      <section className="guide">
        <h2>Change log</h2>
        <p>
          Save the same franchise again, then choose Reload beside the date.
          Comparison requires a previous import of this slot, the same
          controlled team and dates in order.
        </p>
      </section>
    );
  const teams = new Set(events.flatMap((e) => [e.oldTeam, e.newTeam]));
  if (d.controlledTeam != null) teams.add(d.controlledTeam);
  return (
    <section className="guide">
      <h2>Change log</h2>
      <p>
        {d.slot} · {d.baseline} → {d.overview.simulationDate}
      </p>
      <p>
        Changes since the previous import can include manual edits. A club
        change alone cannot confirm a trade. Reusing this slot may compare
        different careers.
      </p>
      {d.progression && (
        <p>
          {d.progression.compared} players matched · {d.progression.unmatched}{" "}
          skipped because identity was missing or uncertain
        </p>
      )}
      <div className="tools" onChange={() => show(50)}>
        <select
          value={club}
          aria-label="Change log team"
          onChange={(e) => setClub(e.target.value)}
        >
          <option value="">All teams</option>
          {[...teams]
            .sort((a, b) => label(a).localeCompare(label(b)))
            .map((id) => (
              <option key={id} value={id}>
                {label(id)}
              </option>
            ))}
        </select>
        <select
          value={field}
          aria-label="Change category"
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All changes</option>
          {[...new Set(events.map((e) => e.field))].sort().map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Search change log"
          placeholder="Find a player"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <p role="status">
        {visible.length} matching changes · {events.length} across the league
      </p>
      {visible.length > 0 && (
        <div className="sheet">
          <table>
            <thead><tr>{headings}</tr></thead>
            <tbody>
              {rows.slice(0, limit).map((e) => (
                <tr key={e.playerId + "-" + e.field}>
                  <td>{e.name}</td>
                  <td>{label(e.newTeam)}</td>
                  <td>{e.field}</td>
                  <td>{e.before}</td>
                  <td>{e.after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {visible.length > limit && (
        <button onClick={() => show(limit + 50)}>Show more</button>
      )}
    </section>
  );
}
