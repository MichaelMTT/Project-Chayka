import type { CSSProperties } from "react";
import { clubField } from "../models/clubColors.mts";
import { useState } from "react";
import type { League, Player } from "../types";
import { Avatar, Crest } from "../components/Artwork";
import { WorkspaceDialog } from "../components/WorkspacePanels";
import { score } from "../components/Season";
import { MatchupReport } from "../components/MatchupReport";

const tabs = ["Depth outlook", "Schedule", "Team history"];
const positions = ["LW", "C", "RW", "LD", "RD", "G"];
const dollars = (n: number) => "$" + n.toLocaleString("en-US");

export function TeamHubLink({ d, team, open, label = "Team hub", detail }: {
  d: League; team: number | null; open: (player: Player) => void; label?: string; detail?: string;
}) {
  if (team == null || !d.teams[team]) return null;
  return <WorkspaceDialog label={label} detail={detail} title={d.teams[team]}>
    <TeamHub key={team} d={d} team={team} open={open} />
  </WorkspaceDialog>;
}

function TeamHub({ d, team, open }: { d: League; team: number; open: (player: Player) => void }) {
  const [tab, setTab] = useState(tabs[0]);
  const [year, setYear] = useState(0);
  const roster = d.players.filter((p) => p.team === team).sort((a, b) =>
    (b.bio.overall ?? -1) - (a.bio.overall ?? -1) || a.name.localeCompare(b.name));
  const eligible = year === 0 ? roster : roster.filter((p) => p.statusCode === 0 && p.term > year);
  const games = d.overview.season.games.filter((g) => g.teams.includes(team));
  const upcoming = games.filter((g) => !g.result && g.day >= (d.overview.simulationDate ?? "")).slice(0, 5);
  const completed = games.filter((g) => !!g.result).slice(-8).reverse();
  const record = d.overview.season.records.find((r) => r.team === team);
  const next = upcoming[0];
  return <div className="team-hub">
    <div className="studio-banner" style={{ "--spot": clubField(d.teams[team]) } as CSSProperties}>
      <div><h2>{record ? `${record.wins}–${record.losses}–${record.otl}, ${record.points} points` : `${roster.length} roster players`}</h2></div>
      <Crest d={d} team={team} />
    </div>
    <div className="tools" role="group" aria-label="Team hub sections">
      {tabs.map((name) => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    {tab === "Depth outlook" && <>
      <div className="tools">
        <label>Season <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[0, 1, 2, 3].map((index) => <option key={index} value={index}>{index ? `+${index} season${index > 1 ? "s" : ""}` : "Current roster"}</option>)}
        </select></label>
        <span>{eligible.length} players</span>
      </div>
      <p>{year ? "Uses current signed contracts and remaining terms. Future moves, extensions and growth are excluded." : "Players by primary position, ranked by stored overall."}</p>
      <div className="team-depth-grid">{positions.map((position) => {
        const depth = eligible.filter((p) => p.position === position);
        return <section className="rotating-panel" key={position}>
          <h3>{position} <small>{depth.length}</small></h3>
          {depth.length ? depth.slice(0, 4).map((p) => <button className="contract-preview-row" key={p.offset} onClick={() => open(p)}>
            <Avatar p={p} /><strong>{p.name}</strong><span>{p.bio.overall ?? "—"} OVR</span>
          </button>) : <p>Open depth</p>}
        </section>;
      })}</div>
    </>}
    {tab === "Schedule" && <>
      <h2>Next five games</h2>
      {!upcoming.length && <p>No verified upcoming dates for this club.</p>}
      {upcoming.map((g) => {
        const away = g.teams[1] === team;
        const opponent = g.teams[away ? 0 : 1];
        return <div className="overview-fixture" key={g.day}><time>{g.day}</time><small>{away ? "@" : "vs"}</small><Crest d={d} team={opponent} /><strong>{d.teams[opponent]}</strong></div>;
      })}
      {next && <WorkspaceDialog label="Matchup report"><MatchupReport d={d} game={next} browse={(_, player) => player && open(player)} /></WorkspaceDialog>}
    </>}
    {tab === "Team history" && <>
      <h2>Recent completed games</h2>
      {!completed.length && <p>No verified results for this club.</p>}
      {completed.map((g) => {
        const home = g.teams[0] === team;
        const opponent = g.teams[home ? 1 : 0];
        return <div className="overview-fixture history-fixture" key={g.day}><time>{g.day}</time><small>{home ? "vs" : "@"}</small>
          <Crest d={d} team={opponent} /><strong>{d.teams[opponent]}</strong><b>{score(g.result!, home)}</b>
        </div>;
      })}
      <h2>Expiring deals</h2>
      {roster.filter((p) => p.statusCode === 0 && p.term === 1 && p.salary > 0).slice(0, 5).map((p) =>
        <button className="contract-preview-row" key={p.offset} onClick={() => open(p)}><Avatar p={p} /><strong>{p.name}</strong><span>{dollars(p.salary)}</span></button>)}
    </>}
  </div>;
}
