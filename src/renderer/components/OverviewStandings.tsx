import type { League } from "../types";
import { clubNamed, nameParts } from "../models/nhlClubs.mjs";
import { RotatingPanel } from "./RotatingPanel";
import { Crest } from "./Artwork";
import { abbreviation } from "../models/matchStyle";
import { FitName } from "./FitName";
import { useSort, type Column } from "./SortHeading";

/** A full division fits, so the leader is always visible. */
const visible = 8;
const divisionOf = (name: string) => clubNamed(name)?.division ?? -1;

export function OverviewStandings({ d, club }: { d: League; club: number }) {
  const division = divisionOf(d.teams[club]);
  const tabs = division < 0 ? ["League"] : ["Division", "Conference", "League"];
  return <RotatingPanel label="Standings" tabs={tabs}>{(index) => {
    const scope = tabs[index];
    const records = d.overview.season.records.filter((row) => {
      if (scope === "League") return true;
      const other = divisionOf(d.teams[row.team]);
      return scope === "Division" ? division === other : other >= 0 && Math.floor(division / 2) === Math.floor(other / 2);
    });
    return records.length ? <Table key={scope} d={d} club={club} records={records} /> : <p>No standings recorded.</p>;
  }}</RotatingPanel>;
}

type Row = League["overview"]["season"]["records"][number];
function Table({ d, club, records }: { d: League; club: number; records: Row[] }) {
  const columns: Column<Row>[] = [
    { key: "club", label: "Club", value: (r) => d.teams[r.team] },
    { key: "gp", label: "GP", value: (r) => r.wins + r.losses + r.otl },
    { key: "wins", label: "W", value: (r) => r.wins }, { key: "losses", label: "L", value: (r) => r.losses },
    { key: "otl", label: "OTL", value: (r) => r.otl }, { key: "points", label: "PTS", value: (r) => r.points },
  ];
  const { rows, headings } = useSort(records, columns);
  const at = rows.findIndex((r) => r.team === club);
  const start = Math.max(0, Math.min(at - 4, rows.length - visible));
  return <table><thead><tr>{headings}</tr></thead><tbody>
    {rows.slice(start, start + visible).map((r, i) => <tr key={r.team} className={r.team === club ? "selected" : ""}>
      <td><span>{start + i + 1}</span><Crest d={d} team={r.team} /><FitName name={d.teams[r.team]} short={[nameParts(d.teams[r.team]).nickname, abbreviation(d, r.team)]} /></td>
      {columns.slice(1).map((c) => <td key={c.key}>{c.value(r)}</td>)}
    </tr>)}
  </tbody></table>;
}
