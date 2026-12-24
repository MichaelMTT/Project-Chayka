import { useState } from "react";
import { CLAUSES } from "../models/frontOffice.mjs";
import type { League, Player } from "../types";
import { NativeBatch } from "./Native";
import { useSort } from "./SortHeading";

type Terms = { salary: number; term: number; contract_type: number; [clause: `clause_${number}`]: number };
const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const original = (p: Player): Terms => ({
  salary: p.salary,
  term: p.term,
  contract_type: p.typeCode,
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ["clause_" + i, p.file.clauses[i] ?? 0])),
});

export function ContractDesk({ d }: { d: League }) {
  const [busy, setBusy] = useState(false);
  const [club, select] = useState(d.controlledTeam ?? -1);
  const [draft, update] = useState<Record<number, Partial<Terms>>>({});
  const [filter, search] = useState("");
  const signed = d.players.filter(
    (p) => p.owner === p.team && p.team >= 0 && p.statusCode === 0,
  );
  const teams = [...new Set(signed.map((p) => p.team))].sort((a, b) =>
    d.teams[a].localeCompare(d.teams[b]),
  );
  const players = signed
    .filter((p) => p.team === club)
    .sort((a, b) => a.term - b.term || b.salary - a.salary);
  const proposed = (p: Player) => ({ ...original(p), ...draft[p.offset] }) as Terms;
  function change(p: Player, k: keyof Terms, value: number) {
    const row = { ...draft[p.offset], [k]: value } as Partial<Terms>;
    if (value === original(p)[k]) delete row[k];
    // Seasons past the end of the deal carry no clause.
    if (k === "term") for (let i = value; i < 8; i++) delete row[`clause_${i}`];
    update({ ...draft, [p.offset]: row });
  }
  const edited = players.filter(
    (p) => Object.keys(draft[p.offset] ?? {}).length,
  );
  const invalid = edited.filter((p) => {
    const t = proposed(p);
    return (
      !Number.isInteger(t.salary) ||
      t.salary < Math.max(5000, d.overview.minimum ?? 0) ||
      t.salary > (d.overview.cap ?? 327675000) ||
      t.salary % 5000 !== 0 ||
      !Number.isInteger(t.term) ||
      t.term < 1 ||
      t.term > 8 ||
      ![0, 1].includes(t.contract_type)
    );
  });
  const batch = edited.map((p) => ({
    offset: p.offset,
    playerId: p.playerId,
    values: draft[p.offset] as Record<string, number>,
  }));
  const view = players.filter((p) =>
    p.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  // Sorted by the saved values, so a row stays put while it is edited.
  const { rows, headings } = useSort(view, [
    { key: "name", label: "Player", value: (p) => p.name },
    { key: "salary", label: "Salary ($)", value: (p) => p.salary },
    { key: "term", label: "Years left", value: (p) => p.term },
    { key: "type", label: "Type", value: (p) => p.typeCode },
  ]);
  return (
    <section className="guide">
      <h2>Contract editor</h2>
      <p>
        Edit existing signed players on one NHL roster. Salary uses $5,000
        steps. Changing remaining years replaces the current term. Set a no-move or
        no-trade clause for each season. Extensions are in Front office.
      </p>
      <div className="tools">
        <select
          aria-label="Contract club"
          value={club}
          disabled={!!edited.length}
          onChange={(e) => {
            select(Number(e.target.value));
            search("");
            update({});
          }}
        >
          {!teams.includes(club) && <option value={club}>Choose a team</option>}
          {teams.map((id) => (
            <option key={id} value={id}>
              {d.teams[id]}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Filter contracts"
          value={filter}
          onChange={(e) => search(e.target.value)}
          placeholder="Find a player"
        />
        <button disabled={busy || !edited.length} onClick={() => update({})}>
          Reset all edits
        </button>
      </div>
      {players.length > 0 && (
        <>
          <h3>Annual commitments</h3>
          <p>
            Flat salaries for the current NHL roster only. Excludes affiliates,
            retention, buyouts and future deals. These totals do not establish
            cap compliance.
          </p>
          <div className="sheet">
            <table>
              <thead>
                <tr>
                  <th>Season</th>
                  <th>Current</th>
                  <th>Proposed</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2].map((i) => {
                  const total = (rows: Terms[]) =>
                    rows.reduce(
                      (sum, t) => sum + (t.term > i ? t.salary : 0),
                      0,
                    );
                  const before = total(players.map(original)),
                    after = total(players.map(proposed));
                  return (
                    <tr key={i}>
                      <td>{i ? "Year " + (i + 1) : "This year"}</td>
                      <td>{money(before)}</td>
                      <td>{invalid.length ? "—" : money(after)}</td>
                      <td>{invalid.length ? "—" : money(after - before)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p role="status">
            {edited.length} edited ·{" "}
            {edited.filter((p) => !view.includes(p)).length} hidden by filter.
            Reset edits before switching clubs.
          </p>
          {!!invalid.length ? (
            <p role="alert">
              Check the league salary limits, $5,000 steps, type and remaining
              years for {invalid.map((p) => p.name).join(", ")}.
            </p>
          ) : (
            edited.length > 0 && (
              <NativeBatch
                key={JSON.stringify(batch)}
                d={d}
                mode="contracts"
                onBusy={setBusy}
                batch={batch}
              />
            )
          )}
          <fieldset disabled={busy} className="sheet">
            <table>
              <thead>
                <tr>{headings}<th>Clauses by season</th><th>Edits</th></tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const t = proposed(p);
                  return (
                    <tr key={p.offset}>
                      <td>{p.name}</td>
                      <td>
                        <input
                          aria-label={p.name + " salary"}
                          type="number"
                          min={Math.max(5000, d.overview.minimum ?? 0)}
                          max={d.overview.cap ?? 327675000}
                          step={5000}
                          value={t.salary || ""}
                          onChange={(e) =>
                            change(p, "salary", Number(e.target.value))
                          }
                        />
                      </td>
                      <td>
                        <select
                          aria-label={p.name + " years"}
                          value={t.term}
                          onChange={(e) =>
                            change(p, "term", Number(e.target.value))
                          }
                        >
                          {![1, 2, 3, 4, 5, 6, 7, 8].includes(t.term) && (
                            <option value={t.term}>Unknown</option>
                          )}
                          {Array.from({ length: 8 }, (_, i) => (
                            <option key={i + 1}>{i + 1}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label={p.name + " type"}
                          value={t.contract_type}
                          onChange={(e) =>
                            change(p, "contract_type", Number(e.target.value))
                          }
                        >
                          {![0, 1].includes(t.contract_type) && (
                            <option value={t.contract_type}>Unknown</option>
                          )}
                          <option value={0}>One-way</option>
                          <option value={1}>Two-way</option>
                        </select>
                      </td>
                      <td className="clause-cells">
                        {Array.from({ length: Math.min(8, t.term) }, (_, i) => (
                          <select key={i} aria-label={`${p.name} clause, season ${i + 1}`} data-clause={t[`clause_${i}`]}
                            value={t[`clause_${i}`]} onChange={(e) => change(p, `clause_${i}`, Number(e.target.value))}>
                            {CLAUSES.map((c, n) => <option key={c} value={n}>{n ? c : "None"}</option>)}
                          </select>
                        ))}
                      </td>
                      <td>
                        <button
                          disabled={!edited.includes(p)}
                          onClick={() => update({ ...draft, [p.offset]: {} })}
                        >
                          Reset
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </fieldset>
        </>
      )}
    </section>
  );
}
