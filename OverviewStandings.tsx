import type { League } from "./main";
import { RotatingPanel } from "./RotatingPanel";
import { Crest } from "./Workspace";

const divisions = [
  ["Bruins", "Sabres", "Red Wings", "Panthers", "Canadiens", "Senators", "Lightning", "Maple Leafs"],
  ["Hurricanes", "Blue Jackets", "Devils", "Islanders", "Rangers", "Flyers", "Penguins", "Capitals"],
  ["Blackhawks", "Avalanche", "Stars", "Wild", "Predators", "Blues", "Mammoth", "Jets"],
  ["Ducks", "Flames", "Oilers", "Kings", "Sharks", "Kraken", "Canucks", "Golden Knights"],
];
const divisionOf = (name: string) => divisions.findIndex((division) => division.some((nick) => name?.endsWith(nick)));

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
    const start = Math.max(0, Math.min(rank - 2, records.length - 5));
    return records.length ? <table><thead><tr><th>Club</th><th>W</th><th>L</th><th>OTL</th><th>PTS</th></tr></thead><tbody>
      {records.slice(start, start + 5).map((row, i) => <tr key={row.team} className={row.team === club ? "selected" : ""}>
        <td>{start + i + 1} <Crest d={d} team={row.team} /> {d.teams[row.team]}</td>
        <td>{row.wins}</td><td>{row.losses}</td><td>{row.otl}</td><td>{row.points}</td>
      </tr>)}
    </tbody></table> : <p>No standings recorded.</p>;
  }}</RotatingPanel>;
}
