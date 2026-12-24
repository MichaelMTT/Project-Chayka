import { outcome } from "./feedback.mjs";
import { Injuries } from "./InjuryReport";
import { GMInbox } from "./GMInbox";
import { useOnline } from "./Online";
import { Avatar, Crest } from "./Workspace";
import { useWatchlist } from "./WatchControls";
import React, { useState } from "react";
import type { League, Player } from "./main";

import { score, Schedule, Transactions } from "./Season";
import { WorkspaceDialog } from "./WorkspacePanels";
import { useClubView } from "./clubView";
import { OverviewStandings } from "./OverviewStandings";
import { TeamHubLink } from "./TeamHub";
import { Paintbrush } from "lucide-react";
import { RotatingPanel } from "./RotatingPanel";
export default function Overview({
  data: d,
  browse,
}: {
  data: League;
  browse: (team?: number, player?: Player) => void;
}) {
  const [hidden, setHidden] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("hiddenWidgets") || "[]"),
  );
  const watch = useWatchlist(d);
  const level = useClubView((state) => state.level);
  const multiplayer = useOnline((state) => state.links.some((link) => link.status !== "Disconnected"));
  const id = d.controlledTeam;
  if (level === "AHL") return <AffiliateOverview d={d} browse={browse} />;
  if (id === null)
    return (
      <main>
        <h1>Team unavailable</h1>Could not confirm the controlled team.{" "}
        <button onClick={() => browse()}>Explore league</button>
      </main>
    );
  const { simulationDate } = d.overview;
  const calendar = d.overview.season;
  const preseason =
    !!simulationDate &&
    !!calendar.regularStart &&
    simulationDate < calendar.regularStart;
  const completed = calendar.games
    .filter(
      (g) =>
        g.teams.includes(id) &&
        g.result &&
        g.preseason === preseason &&
        (!simulationDate || g.day <= simulationDate),
    )
    .sort((a, b) => b.day.localeCompare(a.day));
  const preRecord = { wins: 0, losses: 0, otl: 0 };
  if (preseason)
    for (const game of completed) {
      const r = game.result!;
      const won = game.teams[0] === id ? r.home > r.away : r.away > r.home;
      if (won) preRecord.wins++;
      else if (r.finish === "OT" || r.finish === "SO") preRecord.otl++;
      else preRecord.losses++;
    }
  const watchPanel = (
    <>
      {watch.controls}
      {watch.players.length ? (
        watch.players.map((p) => (
          <button
            key={p.offset}
            className="person"
            onClick={() => browse(p.team, p)}
          >
            <span>{p.position}</span>
            <strong>
              <Avatar p={p} />
              {p.name}
            </strong>
            <span>{d.teams[p.team] || "Unassigned"}</span>
            {p.bio.overall ?? "—"} OVR
          </button>
        ))
      ) : (
        <p>
          Open a player profile to follow skaters, goalies or prospects here.
          Your lists stay in Blue Line.
        </p>
      )}
    </>
  );
  const upcoming = [...d.overview.season.games]
    .sort((a, b) => a.day.localeCompare(b.day))
    .filter(
      (g) =>
        g.teams.includes(id) && !g.result && g.day >= (simulationDate || ""),
    ).slice(0, 5);
  const next = upcoming[0];
  const recentScores = calendar.games.filter((game) =>
    game.result && (!simulationDate || game.day <= simulationDate)
  ).slice(-12).reverse();
  const record = preseason
    ? calendar.games.some((g) => g.preseason && g.teams.includes(id))
      ? preRecord
      : undefined
    : d.overview.season.records.find((r) => r.team === id);
  return (
    <main className="dashboard viewport-overview">
      <div className="clubHeader">
        <Crest d={d} team={id} />
        <div>
          <small>
            {d.slot} {d.overview.year && " · " + d.overview.year}{" "}
            {preseason && " · Preseason"}
          </small>
          <h1>{d.teams[id]}</h1>
          {record && (
            <div className="record">
              {record.wins} W / {record.losses} L / {record.otl} OTL{" "}
              {"points" in record && (
                <strong>{String(record.points)} pts</strong>
              )}
            </div>
          )}
        </div>
        <div className="text-right">
          <WorkspaceDialog label="Customize overview" icon={<Paintbrush size={16} aria-hidden />}>
            {["Standings", "Schedule", "Watchlist", "Injuries", "Transactions"].map((name) => (
              <label className="overview-toggle" key={name}><input type="checkbox" checked={!hidden.includes(name)} onChange={() => {
                const updated = hidden.includes(name) ? hidden.filter((entry) => entry !== name) : [...hidden, name];
                setHidden(updated);
                localStorage.setItem("hiddenWidgets", JSON.stringify(updated));
              }} /> {name}</label>
            ))}
          </WorkspaceDialog>
          <small>FRANCHISE DATE</small>
          <h2>
            {simulationDate
              ? new Date(simulationDate + "T00:00:00Z").toLocaleDateString(
                  "en-US",
                  { timeZone: "UTC", dateStyle: "long" },
                )
              : "Unavailable"}
          </h2>
        </div>
      </div>
      <div className="overview-scoreboard" aria-label="Recent NHL scores">
        <h2>Final scores</h2>
        <div className="overview-ticker" tabIndex={0} aria-label="Scroll recent NHL scores">
          {recentScores.length ? recentScores.map((game) => (
            <div className="ticker-game" key={game.day + "/" + game.teams.join("/")}>
              <div className="ticker-teams">
                {[1, 0].map((side) => <div className="ticker-team" key={side}>
                  <Crest d={d} team={game.teams[side]} />
                  <span title={d.teams[game.teams[side]]}>{d.teams[game.teams[side]]}</span>
                  <strong>{side ? game.result!.away : game.result!.home}</strong>
                </div>)}
              </div>
              <small>{game.day.slice(5)}{game.result!.finish !== "REG" ? " · " + game.result!.finish : ""}</small>
            </div>
          )) : <p>No completed NHL games.</p>}
        </div>
      </div>
      <div className="overview-dashboard-grid overview-three-column">
      <div className="overview-main-column">
      {next && (
        <section className="nextGame" aria-label="Upcoming matchup">
          <div className="matchup-clubs">
            <MatchupClub d={d} team={next.teams[1]} side="Away" />
            <div className="matchup-date"><small>Next game</small><b className="faceoff-mark">VS</b><time dateTime={next.day}>{new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(next.day + "T12:00:00Z"))}</time><span>{next.preseason ? "Preseason" : "Regular season"}</span></div>
            <MatchupClub d={d} team={next.teams[0]} side="Home" />
          </div>
          <MatchupLeaders d={d} teamIds={[next.teams[1], next.teams[0]]} gameType={next.preseason ? 9 : 0} league={0} browse={browse} />
        </section>
      )}
      {completed.length > 0 && <div className="recent-games" aria-label="Last five games">
        <small>Recent form</small>
        {completed.slice(0, 5).map((game) => {
          const home = game.teams[0] === id;
          const opponent = game.teams[home ? 1 : 0];
          return <div key={game.day} title={game.day + " · " + d.teams[opponent]}>
            <Crest d={d} team={opponent} />
            <span>{d.teams[opponent]}</span>
            <strong data-outcome={outcome(game, id)}>{score(game.result!, home)}</strong>
          </div>;
        })}
      </div>}
      </div>
      <aside className="overview-leaders-column">
      <LeagueScoringLeaders d={d} gameType={preseason ? 9 : 0} browse={browse} />
      {!hidden.includes("Watchlist") && <section className="overview-watch">
        <div className="rotation-heading"><h2>Watchlist</h2><WorkspaceDialog label="Manage watchlist">{watchPanel}</WorkspaceDialog></div>
        {watch.players.length ? <div className="overview-watch-players">{watch.players.slice(0, 5).map((p) => (
          <button onClick={() => browse(p.team, p)} key={p.offset}><Avatar p={p} /><strong>{p.name}</strong><span>{p.position} · {p.bio.overall ?? "—"} OVR</span></button>
        ))}</div> : <p>Follow players from their profiles to see them here.</p>}
      </section>}
      </aside>
      <aside className="overview-side-column">
        {!hidden.includes("Standings") && <OverviewStandings d={d} club={id} />}
        {!hidden.includes("Schedule") && <section className="overview-schedule">
          <div className="rotation-heading"><h2>Next five games</h2><WorkspaceDialog label="Full schedule"><Schedule data={d} /></WorkspaceDialog></div>
          {upcoming.length ? upcoming.map((g) => {
            const away = g.teams[1] === id;
            const opponent = g.teams[away ? 0 : 1];
            return <div className="overview-fixture" key={g.day}><time>{g.day}</time><small>{away ? "@" : "vs"}</small><Crest d={d} team={opponent} /><strong>{d.teams[opponent]}</strong></div>;
          }) : <p>No upcoming games available.</p>}
        </section>}
        <div className="tools">
          <TeamHubLink d={d} team={id} open={(p) => browse(p.team, p)} />
          {!hidden.includes("Transactions") && <WorkspaceDialog label="Transactions"><Transactions data={d} leagueToggle /></WorkspaceDialog>}
          {!hidden.includes("Injuries") && <WorkspaceDialog label="Injuries"><Injuries data={d} browse={browse} /></WorkspaceDialog>}
          {multiplayer && <WorkspaceDialog label="GM inbox"><GMInbox key={d.version} d={d} open={(p) => browse(p.team, p)} /></WorkspaceDialog>}
        </div>
      </aside>
      </div>
    </main>
  );
}

function MatchupClub({ d, team, side }: { d: League; team: number; side: string }) {
  const record = d.overview.season.records.find((row) => row.team === team);
  return <div><Crest d={d} team={team} /><strong>{d.teams[team]}</strong>
    <small>{side}{record ? ` · ${record.wins}–${record.losses}–${record.otl}` : ""}</small>
  </div>;
}

type BrowsePlayer = (team?: number, player?: Player) => void;
function LeagueScoringLeaders({ d, gameType, browse }: { d: League; gameType: number; browse: BrowsePlayer }) {
  const keys = ["points", "goals", "assists", "save_pct"];
  const rows = d.players.flatMap((player) => player.stats.filter((stat) =>
    stat.year === d.overview.year && stat.league === 0 && stat.game_type === gameType &&
    (stat.values.gp ?? 0) > 0).map((stat) => ({player, stat})));
  return <RotatingPanel label="NHL leaders" tabs={["Points", "Goals", "Assists", "SV%"]}>{(index) => {
    const key = keys[index];
    const leaders = rows.filter(({stat}) => stat.goalie === (index === 3) && stat.values[key] != null)
      .sort((a,b) => b.stat.values[key]! - a.stat.values[key]! || a.player.name.localeCompare(b.player.name)).slice(0, 5);
    return leaders.length ? <ol className="overview-leader-list">{leaders.map(({player, stat}, rank) =>
      <li key={player.offset + "/" + stat.team}><button onClick={() => browse(stat.team, player)}>
        <span>{rank + 1}</span><Avatar p={player} /><span><strong>{player.name}</strong><small>{d.teams[stat.team]}</small></span>
        <b>{index === 3 ? (stat.values[key]! * 100).toFixed(1) + "%" : stat.values[key]}</b>
      </button></li>)}</ol> : <p>No verified statistics for this selection.</p>;
  }}</RotatingPanel>;
}

function MatchupLeaders({ d, teamIds, league, gameType, browse }: {
  d: League; teamIds: number[]; league: number; gameType: number; browse: BrowsePlayer;
}) {
  const pool = d.players.flatMap((player) => player.stats.filter((s) =>
    s.year === d.overview.year && s.league === league &&
    s.game_type === gameType && teamIds.includes(s.team) && (s.values.gp ?? 0) > 0
  ).map((stat) => ({ player, stat })));
  return <div className="matchup-leaders" aria-label="Scoring leaders">
    {[["points", "Points"], ["goals", "Goals"], ["assists", "Assists"], ["save_pct", "Goalie SV%"]].map(([key, label]) => (
      <div className="matchup-leader-row" key={key}>
        {teamIds.map((team, index) => {
          const leader = pool.filter(({ stat }) => stat.team === team && stat.goalie === (key === "save_pct") && stat.values[key] != null)
            .sort((a, b) => b.stat.values[key]! - a.stat.values[key]! || a.player.name.localeCompare(b.player.name))[0];
          return <React.Fragment key={team}>
            {index === 1 && <small className="matchup-metric">{label}</small>}
            {leader ? <button className={index ? "matchup-right-player" : "matchup-left-player"} onClick={() => browse(team, leader.player)}>
              <Avatar p={leader.player} /><span>{leader.player.name}</span><b>{key === "save_pct" ? (leader.stat.values[key]! * 100).toFixed(1) + "%" : leader.stat.values[key]}</b>
            </button> : <span className="matchup-unavailable">—</span>}
          </React.Fragment>;
        })}
        {teamIds.length === 1 && <small className="matchup-metric">{label}</small>}
      </div>
    ))}
  </div>;
}

function AffiliateOverview({ d, browse }: { d: League; browse: BrowsePlayer }) {
  const team = d.overview.affiliate;
  const roster = team === null ? [] : d.players.filter((p) => p.team === team);
  return <main className="dashboard viewport-overview">
    <div className="clubHeader">
      {team !== null && <Crest d={d} team={team} />}
      <div><small>AHL · {d.slot}</small><h1>{team === null ? "Affiliate unavailable" : d.teams[team]}</h1>
      <p>{roster.length} roster players · {d.overview.simulationDate ?? "Date unavailable"}</p></div>
    </div>
    {team !== null && <>
      <div className="affiliate-overview">
        <section className="nextGame"><h2>AHL scoring leaders</h2>
          <MatchupLeaders d={d} teamIds={[team]} gameType={0} league={1} browse={browse} />
        </section>
        <section className="nextGame"><h2>Affiliate roster</h2>
          {[...roster].sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0)).slice(0, 5).map((p) => (
            <button className="contract-preview-row" key={p.offset} onClick={() => browse(team, p)}>
              <Avatar p={p} /><strong>{p.name}</strong><span>{p.position} · {p.bio.overall ?? "—"} OVR</span>
            </button>
          ))}
        </section>
      </div>
      <p>AHL schedule and standings are unavailable in the current save reader.</p>
    </>}
  </main>;
}
