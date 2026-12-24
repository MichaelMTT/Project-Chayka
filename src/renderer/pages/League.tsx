import { useMemo, useState } from "react";
import { Avatar, Crest } from "../components/Artwork";
import { Backdrop, ClubWall, LeaguePicker } from "../components/ClubWall";
import { Filters, search } from "../components/PlayerFilters";
import { PlayerSpotlight, seasonLine } from "../components/PlayerSpotlight";
import { useSort, type Column } from "../components/SortHeading";
import { useTablePages } from "../components/WorkspacePanels";
import { age, cash, ceiling, matches, signed } from "../models/format";
import { clubLeagues } from "../models/leagueMap.mts";
import { useSpotlight } from "../state/spotlight";
import type { League, Player } from "../types";
import { TeamHubLink } from "./TeamHub";

export type View = { team?: number; player?: Player };

const titles: Record<string, string> = {
  NHL: "National Hockey League", AHL: "American Hockey League", OHL: "Ontario Hockey League",
  QMJHL: "Quebec Maritimes Junior League", WHL: "Western Hockey League", All: "Every player",
};
const groups: Record<string, string[]> = { Forwards: ["LW", "C", "RW"], Defence: ["LD", "RD"], Goalies: ["G"] };

export function Browser({ data: d, view, open }: { data: League; view: View; open: (p: Player) => void }) {
  const leagues = clubLeagues(d);
  const [league, setLeague] = useState<string>(() => view.team === undefined ? "NHL" : leagues.get(view.team) ?? "All");
  const [team, setTeam] = useState<number | null>(view.team ?? null);
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState("All positions");
  const [hand, setHand] = useState("Any hand");
  // A search looks everywhere unless a club is selected, so nobody has to know where a player went.
  const everywhere = !!query.trim() && team === null;
  const players = useMemo(() => d.players.filter((p) =>
    (team !== null ? p.team === team : everywhere || league === "All" || leagues.get(p.team) === league)
    && (position === "All positions" || p.position === position || groups[position]?.includes(p.position))
    && (hand === "Any hand" || p.bio.hand === hand) && matches(p.name, query),
  ), [query, everywhere, team, league, position, hand, d]);
  const columns = useMemo<Column<Player>[]>(() => [
    { key: "name", label: "Player", value: (p) => p.name },
    { key: "club", text: true, label: "Club", value: (p) => d.teams[p.team] },
    { key: "position", label: "Pos", value: (p) => p.position },
    { key: "overall", label: "OVR", value: (p) => p.bio.overall },
    { key: "potential", label: "Potential", value: (p) => ceiling(p.bio.potential) },
    { key: "age", label: "Age", value: (p) => age(p, d) },
    { key: "gp", label: "GP", value: (p) => seasonLine(d, p)?.values.gp },
    { key: "points", label: "PTS", title: "Points. Goalies show save percentage.", value: (p) => p.position === "G" ? null : seasonLine(d, p)?.values.points },
    { key: "salary", label: "Salary", value: (p) => signed(p) ? p.salary : null },
    { key: "term", label: "Years", value: (p) => signed(p) ? p.term : null },
  ], [d]);
  const { rows, sort, headings } = useSort(players, columns, { key: "overall", dir: -1 });
  const pages = useTablePages(rows, JSON.stringify([query, team, league, position, hand, sort]));
  const { current, row } = useSpotlight(pages.rows, open);
  const record = d.overview.season.records.find((r) => r.team === team);
  const best = players.length ? players.map((p) => p.bio.overall ?? 0).sort((a, b) => b - a).slice(0, 20) : [];
  return <main className="work viewport-workspace league-page">
    <div className="page-head">
      <div>
        <h1>{team === null ? titles[league] : d.teams[team]}</h1>
        {team !== null && <p>
          {record && <><b>{record.wins}–{record.losses}–{record.otl}</b> {record.points} points</>}
          {!!best.length && <span><b>{(best.reduce((a, b) => a + b, 0) / best.length).toFixed(1)}</b> average for the top {best.length}</span>}
        </p>}
      </div>
      {team !== null && <TeamHubLink d={d} team={team} open={open} />}
      <LeaguePicker value={league} set={(name) => { setLeague(name); setTeam(null); }} />
    </div>
    <ClubWall d={d} league={league} team={team} pick={setTeam} />
    <div className="tools">
      {search(query, setQuery)}
      <Filters label="Position" values={["All positions", ...Object.keys(groups), "LW", "C", "RW", "LD", "RD"]} value={position} set={setPosition} />
      <Filters label="Shoots or catches" values={["Any hand", "Left", "Right"]} value={hand} set={setHand} />
      <span title={d.checksums + " data checksums passed"}>{players.length.toLocaleString()} players{everywhere && " across every league"}</span>
    </div>
    <div className="table-stage" data-club={team !== null}>
      <div className="stage-table">
        <Backdrop d={d} team={team} />
        <section className="sheet viewport-sheet" ref={pages.sheet}>
          <table><thead><tr>{headings}</tr></thead><tbody>
            {pages.rows.map((p) => {
              const line = seasonLine(d, p)?.values;
              return <tr key={p.offset} {...row(p)}>
                <td><button><Avatar p={p} />{p.name}</button></td>
                <td><span className="club-cell"><Crest d={d} team={p.team} />{d.teams[p.team]}</span></td>
                <td>{p.position}</td>
                <td><b>{p.bio.overall ?? "—"}</b></td>
                <td>{p.bio.potential ?? "—"}</td>
                <td>{age(p, d) ?? "—"}</td>
                <td>{line?.gp ?? "—"}</td>
                <td>{p.position === "G" ? line?.save_pct?.toFixed(3).replace(/^0/, "") ?? "—" : line?.points ?? "—"}</td>
                <td>{signed(p) && p.salary > 0 ? cash(p.salary) : "—"}</td>
                <td>{signed(p) ? p.term : "—"}</td>
              </tr>;
            })}
          </tbody></table>
          {!players.length && <p>No players match. Clear the search or a filter.</p>}
        </section>
        {pages.pager}
      </div>
      {current && <PlayerSpotlight d={d} p={current} open={open} />}
    </div>
  </main>;
}
