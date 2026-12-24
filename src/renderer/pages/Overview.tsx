import { Paintbrush } from "lucide-react";
import React, { useState } from "react";
import { useClubView } from "../state/clubView";
import { clubResult, daysBetween, seasonThrough, type Game } from "../models/gameContext.mjs";
import { fitName, GameSummary, longDay, matchStyle, shortDay } from "./GameSummary";
import { GMInbox } from "../components/GMInbox";
import { Injuries } from "../components/InjuryReport";
import type { League, Player } from "../types";
import { clubSample } from "../models/matchupModel.mjs";
import { MatchupReport } from "../components/MatchupReport";
import { clubNamed, nameParts } from "../models/nhlClubs.mjs";
import { useOnline } from "./Online";
import { OverviewStandings } from "../components/OverviewStandings";
import { RotatingPanel } from "../components/RotatingPanel";
import { Schedule, Transactions } from "../components/Season";
import { TeamHubLink } from "./TeamHub";
import { useWatchlist } from "../components/WatchControls";
import { Avatar, Crest } from "../components/Artwork";
import { WorkspaceDialog } from "../components/WorkspacePanels";

const optionalPanels = ["Standings", "Schedule", "Watchlist", "Injuries", "Transactions"];

export default function Overview({ data: d, browse }: { data: League; browse: BrowsePlayer }) {
  const [hidden, setHidden] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("hiddenWidgets") || "[]"),
  );
  const watch = useWatchlist(d);
  const level = useClubView((state) => state.level);
  const multiplayer = useOnline((state) =>
    state.links.some((link) => link.status !== "Disconnected"),
  );
  const id = d.controlledTeam;
  if (level === "AHL") return <AffiliateOverview d={d} browse={browse} />;
  if (id === null)
    return (
      <main>
        <h1>Team unavailable</h1>Could not confirm the controlled team.{" "}
        <button onClick={() => browse()}>Explore league</button>
      </main>
    );
  const shows = (panel: string) => !hidden.includes(panel);
  function toggle(panel: string) {
    const updated = shows(panel) ? [...hidden, panel] : hidden.filter((name) => name !== panel);
    setHidden(updated);
    localStorage.setItem("hiddenWidgets", JSON.stringify(updated));
  }
  const open = (player: Player) => browse(player.team, player);
  const { simulationDate, season, affiliate } = d.overview;
  const today = simulationDate ?? "";
  const games = [...season.games].sort((a, b) => a.day.localeCompare(b.day));
  const played = games.filter((g) => g.result && (!today || g.day <= today));
  const own = games.filter((g) => g.teams.includes(id));
  const upcoming = own.filter((g) => !g.result && g.day >= today).slice(0, 5);
  const recent = own.filter((g) => played.includes(g)).slice(-5);
  const next = upcoming[0];
  const preseason = next?.preseason ?? recent.at(-1)?.preseason ?? false;
  const stage = preseason ? 9 : 0;
  const latestDay = played.at(-1)?.day;
  const injured = d.players.filter((p) => p.injury && (p.team === id || p.team === affiliate));
  const latestMove = d.activity
    ?.filter((entry) => [entry.source, entry.destination].includes(id))
    .reduce<NonNullable<League["activity"]>[number] | undefined>(
      (last, entry) => (!last || entry.day >= last.day ? entry : last),
      undefined,
    );
  return (
    <main className="dashboard viewport-overview club-overview">
      <h1 className="sr-only">{d.teams[id]} overview</h1>
      <section className="score-strip" aria-label="Latest NHL scores">
        <h2>{latestDay ? shortDay(latestDay) : "Scores"}</h2>
        <div tabIndex={0} aria-label="Scroll latest scores">
          {played.slice(-16).reverse().map((game) => (
            <GameLink key={game.day + game.teams.join("/")} d={d} game={game} open={open}>
              <span className="strip-game">
                {[1, 0].map((side) => {
                  const goals = [game.result!.home, game.result!.away];
                  return (
                    <span key={side} data-lost={goals[side] < goals[1 - side]}>
                      <Crest d={d} team={game.teams[side]} />
                      {shortName(d, game.teams[side])}
                      <b>{goals[side]}</b>
                    </span>
                  );
                })}
              </span>
              <small>{game.day === latestDay ? "" : shortDay(game.day)} {game.result!.finish === "REG" ? "" : game.result!.finish}</small>
            </GameLink>
          ))}
          {!played.length && <p>No completed NHL games yet.</p>}
        </div>
      </section>
      {next ? <NextGame d={d} game={next} browse={browse} /> : <SeasonHero d={d} team={id} />}
      {shows("Schedule") && (
        <section className="season-strip" aria-label="Recent and upcoming games">
          {recent.map((game) => {
            const result = clubResult(game, id)!;
            return (
              <GameLink key={game.day} d={d} game={game} open={open}>
                <time dateTime={game.day}>{shortDay(game.day)}</time>
                <span><Crest d={d} team={result.opponent} />{result.home ? "vs" : "at"} {shortName(d, result.opponent)}</span>
                <strong data-outcome={result.outcome}>
                  {result.outcome === "W" ? "W" : "L"} {result.scored}–{result.allowed}
                  {result.finish === "REG" ? "" : " " + result.finish}
                </strong>
              </GameLink>
            );
          })}
          <div className="strip-today">
            <span>Today</span>
            <strong>{today ? shortDay(today) : "Date unavailable"}</strong>
            <WorkspaceDialog label="Full schedule"><Schedule data={d} /></WorkspaceDialog>
          </div>
          {upcoming.map((game) => {
            const home = game.teams[0] === id;
            const opponent = game.teams[home ? 1 : 0];
            const record = season.records.find((r) => r.team === opponent);
            return (
              <div key={game.day} className="strip-fixture">
                <time dateTime={game.day}>{shortDay(game.day)}</time>
                <span><Crest d={d} team={opponent} />{home ? "vs" : "at"} {shortName(d, opponent)}</span>
                <strong>{record ? `${record.wins}–${record.losses}–${record.otl}` : "—"}</strong>
              </div>
            );
          })}
        </section>
      )}
      <div className="overview-columns">
        {shows("Standings") && <OverviewStandings d={d} club={id} />}
        {next && (
          <section className="head-to-head" aria-label="Matchup leaders">
            <div className="rotation-heading">
              <h2>Who to watch</h2>
              <WorkspaceDialog label="Matchup report">
                <MatchupReport d={d} game={next} browse={browse} />
              </WorkspaceDialog>
            </div>
            <MatchupLeaders d={d} teamIds={[next.teams[1], next.teams[0]]} gameType={stage} league={0} browse={browse} />
          </section>
        )}
        <section className="club-desk" aria-label="Your club">
          <div className="rotation-heading">
            <h2>Leading {nameParts(d.teams[id]).place}</h2>
            <WorkspaceDialog label="Customize" title="Customize overview" icon={<Paintbrush size={14} aria-hidden />}>
              {optionalPanels.map((name) => (
                <label className="overview-toggle" key={name}>
                  <input type="checkbox" checked={shows(name)} onChange={() => toggle(name)} /> {name}
                </label>
              ))}
            </WorkspaceDialog>
          </div>
          <TopPerformer d={d} team={id} stage={stage} browse={browse} />
          <div className="desk-links">
            <TeamHubLink d={d} team={id} open={open} label="Team hub" detail="Depth, schedule and history" />
            {shows("Injuries") && (
              <WorkspaceDialog label="Injuries" detail={injured.length ? `${injured.length} out across the organization` : "Everyone healthy"}>
                <Injuries data={d} browse={browse} />
              </WorkspaceDialog>
            )}
            {shows("Transactions") && (
              <WorkspaceDialog label="Transactions" detail={latestMove ? `${latestMove.name}, ${latestMove.kind.toLowerCase()}, ${shortDay(latestMove.day)}` : "No recorded moves"}>
                <Transactions data={d} leagueToggle />
              </WorkspaceDialog>
            )}
            {multiplayer && (
              <WorkspaceDialog label="GM inbox" detail="Messages from your league">
                <GMInbox key={d.version} d={d} open={open} />
              </WorkspaceDialog>
            )}
          </div>
        </section>
        <div className="league-column">
          <LeagueScoringLeaders d={d} gameType={stage} browse={browse} />
        </div>
        {shows("Watchlist") && (
          <section className="overview-watch" aria-label="Watchlist">
            <div className="rotation-heading">
              <h2>Watchlist</h2>
              <WorkspaceDialog label="Manage watchlist">
                {watch.controls}
                {watch.players.map((p) => (
                  <button key={p.offset} className="person" onClick={() => open(p)}>
                    <span>{p.position}</span>
                    <strong><Avatar p={p} />{p.name}</strong>
                    <span>{d.teams[p.team] || "Unassigned"}</span>
                    {p.bio.overall ?? "—"} OVR
                  </button>
                ))}
              </WorkspaceDialog>
            </div>
            {watch.players.length ? (
              <ol className="overview-leader-list">
                {watch.players.slice(0, 6).map((p) => (
                  <li key={p.offset}>
                    <button onClick={() => open(p)}>
                      <span>{p.position}</span>
                      <Avatar p={p} />
                      <span><strong>{p.name}</strong><small>{d.teams[p.team] || "Unassigned"}</small></span>
                      <b>{p.bio.overall ?? "—"}</b>
                    </button>
                  </li>
                ))}
              </ol>
            ) : <p>Open a player's profile and follow them to keep track of them here.</p>}
          </section>
        )}
      </div>
    </main>
  );
}

const shortName = (d: League, team: number) =>
  clubNamed(d.teams[team])?.abbreviation ?? d.teams[team];

function GameLink({ d, game, open, children }: {
  d: League; game: Game; open: (p: Player) => void; children: React.ReactNode;
}) {
  const { home, away } = game.result!;
  const label = `${d.teams[game.teams[1]]} ${away}, ${d.teams[game.teams[0]]} ${home}, ${shortDay(game.day)}`;
  return (
    <WorkspaceDialog label={label} title="Game summary" trigger={children}>
      <GameSummary d={d} game={game} open={open} />
    </WorkspaceDialog>
  );
}

function countdown(from: string | null, day: string) {
  if (!from) return "Next game";
  const days = daysBetween(from, day);
  return days === 0 ? "Tonight" : days === 1 ? "Tomorrow" : `In ${days} days`;
}

function NextGame({ d, game, browse }: { d: League; game: Game; browse: BrowsePlayer }) {
  return (
    <section className="split-hero next-hero" aria-label="Next game" style={matchStyle(d, game)}>
      {[1, 0].map((side) => {
        const team = game.teams[side];
        return (
          <button key={team} className={side ? "away-side" : "home-side"} onClick={() => browse(team)}>
            <ClubSide d={d} team={team} preseason={game.preseason} />
          </button>
        );
      })}
      <div className="split-center">
        <strong>{countdown(d.overview.simulationDate, game.day)}</strong>
        <time dateTime={game.day}>{longDay(game.day)}</time>
        <span>{game.preseason ? "Preseason" : "Regular season"}</span>
      </div>
    </section>
  );
}

/** Shown when the save has no scheduled game left to preview. */
function SeasonHero({ d, team }: { d: League; team: number }) {
  const club = clubNamed(d.teams[team]);
  return (
    <section
      className="split-hero solo-hero"
      aria-label="Your club"
      style={{ "--home-field": club?.field ?? "#2c353e" } as React.CSSProperties}
    >
      <div className="home-side"><ClubSide d={d} team={team} preseason={false} /></div>
    </section>
  );
}

function ClubSide({ d, team, preseason }: { d: League; team: number; preseason: boolean }) {
  const { place, nickname } = nameParts(d.teams[team]);
  const { simulationDate, season: { games } } = d.overview;
  const last = games.filter((g) => g.preseason === preseason && clubResult(g, team) && (!simulationDate || g.day <= simulationDate)).at(-1);
  const season = last && seasonThrough(games, last, team);
  const record = preseason ? season : d.overview.season.records.find((r) => r.team === team);
  return (
    <>
      <Crest d={d} team={team} />
      <span className="club-name">
        <span>{place}</span>
        <strong style={fitName(nickname)}>{nickname}</strong>
        <span className="club-line">
          <b>{record ? `${record.wins}–${record.losses}–${record.otl}` : "0–0–0"}</b>
          {record && !preseason && <span>{record.points} points</span>}
          <span className="form-pips" aria-label="Last five games, newest last">
            {season?.games.slice(-5).map((g) => {
              const { outcome } = clubResult(g, team)!;
              return <i key={g.day} data-outcome={outcome}>{outcome === "OTL" ? "OT" : outcome}</i>;
            })}
          </span>
        </span>
      </span>
    </>
  );
}

function TopPerformer({ d, team, stage, browse }: { d: League; team: number; stage: 0 | 9; browse: BrowsePlayer }) {
  const { points, goalies } = clubSample(d, team, 0, stage);
  const [skater, goalie] = [points[0], goalies[0]];
  if (!skater && !goalie) return <p>Leaders appear after your first completed game.</p>;
  const line = (values: [string, React.ReactNode][]) => (
    <span className="stat-line">
      {values.map(([label, value]) => <span key={label}><b>{value ?? "—"}</b>{label}</span>)}
    </span>
  );
  return (
    <div className="performers">
      {skater && (
        <button className="lead-performer" onClick={() => browse(team, skater.player)}>
          <Avatar p={skater.player} />
          <span>
            <strong>{skater.player.name}</strong>
            {line([["goals", skater.v.goals], ["assists", skater.v.assists], ["points", skater.v.points]])}
          </span>
        </button>
      )}
      {goalie && (
        <button onClick={() => browse(team, goalie.player)}>
          <Avatar p={goalie.player} />
          <span>
            <strong>{goalie.player.name}</strong>
            {line([
              ["record", [goalie.v.wins, goalie.v.losses, goalie.v.otl].map((n) => n ?? "—").join("–")],
              ["save %", goalie.v.save_pct?.toFixed(3).replace(/^0/, "")],
            ])}
          </span>
        </button>
      )}
    </div>
  );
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
    {[["points", "Points"], ["goals", "Goals"], ["assists", "Assists"], ["save_pct", "Save %"]].map(([key, label]) => (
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
