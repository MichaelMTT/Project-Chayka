import { useState } from "react";
import { Clause } from "../components/Abilities";
import { Avatar } from "../components/Artwork";
import { Filters, search } from "../components/PlayerFilters";
import { cards } from "../components/SummaryCards";
import { useTablePages, WorkspaceDialog } from "../components/WorkspacePanels";
import { contractGroup } from "../models/feedback.mjs";
import { cash, matches, seasonName } from "../models/format";
import { assigned, charge, payroll, usePlan } from "../state/rosterPlan";
import type { Player, Props } from "../types";
import { TeamHubLink } from "./TeamHub";

export function Contracts({ d, open }: Props) {
  const [picked, pick] = useState<number>();
  const { plan } = usePlan(d);
  const [mode, set] = useState("As saved"),
    [group, filter] = useState("All records"),
    [q, setQ] = useState("");
  const changes = mode === "Local plan" ? plan : {};
  const team = d.controlledTeam ?? -1;
  const category = (p: Player) => contractGroup(p, team, d.overview.affiliate);
  const records = d.players.filter((p) => category(p)).sort((a, b) => b.salary - a.salary);
  const players = records.filter((p) => category(p) === "Signed");
  const { cap, year, minimum, capEnabled } = d.overview;
  const hit = payroll(d, changes);
  const years = Array.from(
    { length: Math.min(8, Math.max(5, ...players.map((p) => p.term))) },
    (_, i) => i,
  );
  const rows = records.filter((p) => {
    if (!matches(p.name, q)) return false;
    if (group === "All records" || group === category(p)) return true;
    if (category(p) !== "Signed") return false;
    if (group === "Expiring") return p.term === 1;
    if (group === "NHL") return assigned(p, d, changes) === team;
    if (group === "Outside NHL") return assigned(p, d, changes) !== team;
    return group === "All contracts";
  });
  const total = (i: number) => {
    const due = rows.filter((p) => category(p) === "Signed" && p.term > i);
    return due.some((p) => !(p.salary > 0)) ? "Unknown" : cash(due.reduce((n, p) => n + p.salary, 0));
  };
  const capPage = useTablePages(rows, JSON.stringify([mode, group, q]));
  const featured = capPage.rows.find((p) => p.offset === picked) ?? capPage.rows[0];
  if (d.controlledTeam === null) return <main>Controlled team unavailable.</main>;
  return (
    <main className="work viewport-workspace contracts-workspace">
      <small>
        {d.slot} / {d.teams[d.controlledTeam]}
      </small>
      <h1>Contracts</h1>
      {cards({
        "Salary cap": capEnabled === false ? "Disabled" : cap ? cash(cap) : "—",
        "Est. team hit": hit === null ? "—" : cash(hit),
        "Est. cap space":
          cap && capEnabled && hit !== null ? cash(cap - hit) : "—",
        "Expiring contracts": players.filter((p) => p.term === 1).length,
      })}
      <div className="tools">
        <Filters
          label="Cap scenario"
          values={["As saved", "Local plan"]}
          value={mode}
          set={set}
        />
        <Filters
          label="Contracts"
          values={["All records", "All contracts", "NHL", "Outside NHL", "Expiring", "Unsigned rights", "Affiliate only", "Unverified contract"]}
          value={group}
          set={filter}
        />
        {search(q, setQ)}
        <span>{rows.length} records</span>
        <TeamHubLink d={d} team={team} open={open} />
      <WorkspaceDialog label="How cap estimates work"><p className="notice">
        Exact cap space unavailable. Estimates exclude retention, buyouts and
        daily accrual. Assigned one-way contracts count above{" "}
        {minimum ? cash(minimum + 375000) : "the relief threshold"}.
      </p>
      <p>
        Only signed organization contracts count toward totals. Affiliate-only players lack matching NHL ownership. Two-way pay does not establish waiver eligibility. Projections assume flat salary through the stored term. Only the hit column applies roster relief. Gold marks the final year of the current term. Free agency class is unverified.
      </p></WorkspaceDialog>
      </div>
      <div className="league-workspace-grid data-split">
      <div className="league-table">
      <section className="sheet viewport-sheet" ref={capPage.sheet}>
        <table>
          <thead>
            <tr>
              <th>Player</th>
              <th>Type</th>
              <th>Clause</th>
              <th>Est. hit</th>
              {years.map((i) => (
                <th key={i}>
                  {year ? seasonName(year + i) : "Year " + (i + 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {capPage.rows.map((p) => {
              const counted = category(p) === "Signed";
              const h = counted ? charge(p, d, changes) : null;
              return (
                <tr key={p.offset} className={"player-hit-row " + (featured === p ? "selected" : "")} onClick={() => pick(p.offset)}>
                  <td>
                    <button onClick={() => pick(p.offset)}>
                      <Avatar p={p} />
                      {p.name}
                    </button>
                  </td>
                  <td>{counted ? (["One-way", "Two-way"][p.typeCode] ?? "—") : category(p)}</td>
                  <td><Clause code={counted ? p.file.clauses[0] : 0} /></td>
                  <td>{h === null ? "—" : cash(h)}</td>
                  {years.map((i) => (
                    <td key={i} className={counted && i + 1 === p.term ? "expiry" : ""}>
                      {counted && i < p.term ? (p.salary > 0 ? cash(p.salary) : "Unknown")
                        : counted && p.file.extension && i < p.term + p.file.extension.term
                          ? <span className="extended" title="Signed extension">{cash(p.file.extension.salary)}</span> : "—"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th>Filtered salaries</th>
              <th />
              <th />
              <th />
              {years.map((i) => (
                <th key={i}>{total(i)}</th>
              ))}
            </tr>
          </tfoot>
        </table>
      </section>
      {capPage.pager}
      </div>
      {featured && <aside className="data-preview contract-spotlight" aria-label="Selected contract">
        <div className="data-preview-identity">
          <Avatar p={featured} large />
          <div><small>{featured.position} · {d.teams[featured.team] ?? "Unassigned"}</small>
            <h2>{featured.name}</h2><span>{category(featured) ?? "Unverified contract"}</span></div>
        </div>
        <dl className="data-preview-metrics">
          <div><dt>Annual salary</dt><dd>{category(featured) === "Signed" && featured.salary > 0 ? cash(featured.salary) : "—"}</dd></div>
          <div><dt>Remaining term</dt><dd>{category(featured) === "Signed" ? featured.term + " yr" : "—"}</dd></div>
          <div><dt>Estimated hit</dt><dd>{(() => { const estimate = category(featured) === "Signed" ? charge(featured, d, changes) : null; return estimate == null ? "—" : cash(estimate); })()}</dd></div>
          <div><dt>Clauses by season</dt><dd className="clause-years">{featured.file.clauses.some(Boolean) ? featured.file.clauses.map((code, i) => <span key={i}>{year ? seasonName(year + i) : "Year " + (i + 1)} {code ? <Clause code={code} /> : "None"}</span>) : "None"}</dd></div>
          {featured.file.extension && <div><dt>Extension</dt><dd>{cash(featured.file.extension.salary)} for {featured.file.extension.term} yr</dd></div>}
          <div><dt>Overall</dt><dd>{featured.bio.overall ?? "—"}</dd></div>
        </dl>
        <button className="primary" onClick={() => open(featured)}>Full profile</button>
      </aside>}
      </div>
    </main>
  );
}
