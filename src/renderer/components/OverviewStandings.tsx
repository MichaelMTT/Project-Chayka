import type { League } from "../types";
import { clubNamed } from "../models/nhlClubs.mjs";
import { RotatingPanel } from "./RotatingPanel";
import { Crest } from "./Artwork";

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
    const rank = records.findIndex((row) => row.team === club);
    const start = Math.max(0, Math.min(rank - 4, records.length - visible));
    return records.length ? <table><thead><tr><th>Club</th><th>GP</th><th>W</th><th>L</th><th>OTL</th><th>PTS</th></tr></thead><tbody>
      {records.slice(start, start + visible).map((row, i) => <tr key={row.team} className={row.team === club ? "selected" : ""}>
        <td><span>{start + i + 1}</span><Crest d={d} team={row.team} />{d.teams[row.team]}</td>
        <td>{row.wins + row.losses + row.otl}</td><td>{row.wins}</td><td>{row.losses}</td><td>{row.otl}</td><td>{row.points}</td>
      </tr>)}
    </tbody></table> : <p>No standings recorded.</p>;
  }}</RotatingPanel>;
}
