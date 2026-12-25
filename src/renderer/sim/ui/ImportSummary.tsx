import { useMemo, useState } from "react";
import { matches } from "../../models/format";
import {
  broughtOver,
  isLeftOut,
  leftOut,
  leftOutReasons,
  type ImportReport,
  type LeftOutReason,
  type Outcome,
  type ReportPlayer,
} from "../franchise/importReport.mts";
import { Table, type Col } from "./Table";

const count = (n: number) => n.toLocaleString("en-US");
const brought = { signed: "Signed", rights: "Unsigned rights", unsigned: "Free agent" };
const said = (o: Outcome) => (isLeftOut(o) ? leftOutReasons[o] : brought[o]);
/** The status number helps to find out what an unusual record is. */
const reason = (p: ReportPlayer) =>
  said(p.outcome) +
  (p.outcome === "clubStatus" || p.outcome === "freeStatus" ? ` (status ${p.status})` : "");

type Row = ReportPlayer & { id: string };
const base: Col<Row>[] = [
  { key: "name", label: "Name", value: (p) => p.name, text: true },
  { key: "position", label: "Position", value: (p) => p.position, text: true },
  { key: "club", label: "Club", value: (p) => p.club, text: true },
];
const missing: Col<Row>[] = [
  ...base,
  { key: "reason", label: "Reason", value: reason, text: true },
];
const twins: Col<Row>[] = [
  ...base,
  { key: "birth", label: "Born", value: (p) => p.birth, text: true },
  {
    key: "outcome",
    label: "Result",
    value: (p) => (isLeftOut(p.outcome) ? "Left out" : `Brought over: ${said(p.outcome)}`),
    text: true,
  },
];

/** Which players of a save come over, and why the others do not */
export function ImportSummary({ report }: { report: ImportReport }) {
  const [find, setFind] = useState("");
  const rows = useMemo(() => report.leftOut.map((p, i) => ({ ...p, id: String(i) })), [report]);
  const pairs = useMemo(
    () => report.duplicates.flatMap((g, i) => g.map((p, j) => ({ ...p, id: `${i}-${j}` }))),
    [report],
  );
  const found = rows.filter((p) => matches(p.name, find));
  const line = (label: string, n: number, sub = false) => (
    <tr key={label}>
      <td
        data-text
        className={sub ? "fx-muted" : undefined}
        style={sub ? { paddingLeft: "1.6rem" } : undefined}
      >
        {label}
      </td>
      <td>{count(n)}</td>
    </tr>
  );
  return (
    <section>
      <h2>Players from your save</h2>
      <table
        className="fx-table"
        aria-label="Players read, brought over and left out"
        style={{ maxWidth: "42rem" }}
      >
        <tbody>
          {line("Players read", report.read)}
          {line("Brought over", broughtOver(report))}
          {line("Signed", report.brought.signed, true)}
          {line("Unsigned rights", report.brought.rights, true)}
          {line("Free agents", report.brought.unsigned, true)}
          {line("Left out", leftOut(report))}
          {(Object.keys(leftOutReasons) as LeftOutReason[])
            .filter((k) => report.reasons[k])
            .map((k) => line(leftOutReasons[k], report.reasons[k], true))}
        </tbody>
      </table>
      {rows.length > 0 && (
        <details>
          <summary>Players left out ({count(rows.length)})</summary>
          <div className="fx-actions">
            <input
              type="search"
              aria-label="Search players left out by name"
              placeholder="Search by name"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          </div>
          <Table
            label="Players left out"
            rows={found}
            cols={missing}
            id={(p) => p.id}
            empty="No player left out has this name."
          />
        </details>
      )}
      {pairs.length > 0 && (
        <details>
          <summary>Likely duplicates ({count(report.duplicates.length)})</summary>
          <p className="fx-muted">
            These players share a name and birth date. None was removed for that.
          </p>
          <Table label="Likely duplicates" rows={pairs} cols={twins} id={(p) => p.id} />
        </details>
      )}
      {report.noBirth > 0 && (
        <p className="fx-muted">
          Players without a birth date, not checked for duplicates: {count(report.noBirth)}
        </p>
      )}
    </section>
  );
}
