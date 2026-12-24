import {
  ColumnDef,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import React, { useState } from "react";
import { Avatar, Crest } from "../components/Artwork";
import { CardSkills } from "../components/PlayerCard";
import { StatSnapshot } from "../components/StatSnapshot";
import { useTablePages } from "../components/WorkspacePanels";
import { matches, signed } from "../models/format";
import type { League, Player } from "../types";
import { TeamHubLink } from "./TeamHub";

const money = (x: number) => "$" + x.toLocaleString("en-US");

export type View = { team?: number; player?: Player };

export function Browser({
  data: d,
  view,
  open,
}: {
  data: League;
  view: View;
  open: (p: Player) => void;
}) {
  const [query, setQuery] = useState("");
  const [team, setTeam] = useState(String(view.team ?? ""));
  const [position, setPosition] = useState("");
  const [hand, setHand] = useState("");
  const [picked, pick] = useState<Player | undefined>(view.player);
  const players = React.useMemo(
    () =>
      d.players.filter(
        (p) => (!team || String(p.team) === team) && (!position || p.position === position) &&
          (!hand || p.bio.hand === hand) && matches(p.name, query),
      ),
    [query, team, position, hand, d],
  );
  const columns = React.useMemo<ColumnDef<Player>[]>(
    () => [
      { accessorKey: "name", header: "Player" },
      { id: "club", accessorFn: (p) => d.teams[p.team], header: "Team" },
      { accessorKey: "position", header: "Pos" },
      { id: "overall", accessorFn: (p) => p.bio.overall, header: "OVR" },
      { accessorKey: "salary", header: "Annual salary" },
      { accessorKey: "term", header: "Years" },
    ],
    [d],
  );
  const t = useReactTable({
    data: players,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const leaguePage = useTablePages(t.getRowModel().rows, JSON.stringify([query, team, position, hand, t.getState().sorting]));
  const p =
    picked && leaguePage.rows.some((row) => row.original === picked)
      ? picked
      : leaguePage.rows[0]?.original;
  const seasonLine = p?.stats.find((line) => line.year === d.overview.year && line.team === p.team && line.game_type === 0)
    ?? p?.stats.find((line) => line.year === d.overview.year && line.team === p.team && line.game_type === 9);
  return (
    <main className="work viewport-workspace league-workspace">
      <small>
        {d.slot}　 /　 {d.checksums} DATA CHECKSUMS PASSED
      </small>
      <h1>League database</h1>
      <div className="tools">
        <input
          type="search"
          placeholder="Search players"
          aria-label="Search players"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Team"
          value={team}
          onChange={(e) => setTeam(e.target.value)}
        >
          <option value="">All teams</option>
          {Object.entries(d.teams)
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
        <select aria-label="Position" value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="">All positions</option>
          {["LW", "C", "RW", "LD", "RD", "G"].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Handedness" value={hand} onChange={(e) => setHand(e.target.value)}>
          <option value="">Any handedness</option><option>Left</option><option>Right</option>
        </select>
        <span>{players.length.toLocaleString()} players</span>
        {p && <button className="league-compact-profile" onClick={() => open(p)}>Full profile</button>}
      </div>
      <div className="league-workspace-grid">
        <div className="league-table">
        <section className="sheet viewport-sheet" ref={leaguePage.sheet}>
          <table>
            <thead>
              <tr>
                {t.getFlatHeaders().map((h) => (
                  <th key={h.id}>
                    <button onClick={h.column.getToggleSortingHandler()}>
                      {String(h.column.columnDef.header)}{" "}
                      {h.column.getIsSorted() === "asc"
                        ? "↑"
                        : h.column.getIsSorted()
                          ? "↓"
                          : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leaguePage.rows.map(({ original: r }) => (
                <tr
                  key={r.offset}
                  className={p === r ? "selected" : ""}
                  onClick={() => pick(r)}
                >
                  <td>
                    <button>
                      <Avatar p={r} />
                      {r.name}
                    </button>
                  </td>
                  <td>{d.teams[r.team]}</td>
                  <td>{r.position}</td>
                  <td>{r.bio.overall ?? "—"}</td>
                  <td>{signed(r) ? money(r.salary) : "—"}</td>
                  <td>{signed(r) ? r.term : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {leaguePage.pager}
        </div>
        {p && (
          <section className="league-player-card">
            <div className="league-player-hero">
              <div className="league-player-art"><Avatar p={p} large /></div>
              <div className="league-player-identity">
                {d.teams[p.team] && <Crest d={d} team={p.team} />}
                <small>{p.position} · {d.teams[p.team]}</small>
                <h2>{p.name}</h2>
                {p.bio.hand && <p>{p.position === "G" ? "Catches" : "Shoots"} {p.bio.hand.toLowerCase()}</p>}
              </div>
            </div>
            <div className="league-preview-season">
            <small>{seasonLine?.game_type === 9 ? "PRESEASON" : "REGULAR SEASON"}</small>
            <StatSnapshot player={p} values={seasonLine?.values} />
            </div>
            <div className="league-preview-details">
            <div className="league-skill-summary">
              <div><small>Overall</small><strong>{p.bio.overall ?? "—"}</strong></div>
              <div><small>Potential</small><strong>{p.bio.potential ?? "—"}</strong></div>
              <div><small>Annual salary</small><strong>{signed(p) ? money(p.salary) : "—"}</strong>
                <span>{signed(p) ? p.term + " years remaining" : p.statusCode === 1 ? "Unsigned" : "Contract unavailable"}</span>
              </div>
            </div>
            <div className="player-card league-compact-skills"><CardSkills p={p} compact /></div>
            </div>
            <button className="primary" onClick={() => open(p)}>
              Full profile
            </button>
            <TeamHubLink d={d} team={p.team} open={open} />
          </section>
        )}
      </div>
    </main>
  );
}
