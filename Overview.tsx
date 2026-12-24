import { MatchupReport } from "./MatchupReport";
import { outcome } from "./feedback.mjs";
import { Injuries } from "./InjuryReport";
import { PlanningBackup } from "./PlanningBackup";
import { GMInbox } from "./GMInbox";
import { useOnline } from "./Online";
import { RosterOutlook } from "./RosterOutlook";
import { Avatar, Crest } from "./Workspace";
import { payroll as estimate } from "./Hockey";
import { useWatchlist } from "./WatchControls";
import React, { useState } from "react";
import {
  BarChart,
  Bar,
  Tooltip,
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import type { League, Player } from "./main";

const dollars = (n: number | null) =>
  n === null
    ? "Unavailable"
    : n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
const sum = (players: Player[]) => players.reduce((s, p) => s + p.salary, 0);
import { score, Schedule, Standings, Transactions } from "./Season";
import { WorkspaceDialog } from "./WorkspacePanels";
import { useClubView } from "./clubView";
const widgets = [
  "Schedule",
  "Standings",
  "Injuries",
  "Transactions",
  "Commitments",
  "Roster depth",
  "Expiring contracts",
  "Top salaries",
  "Scoring leaders",
  "Watchlist",
];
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
  const { simulationDate, affiliate, cap, floor, capEnabled } = d.overview;
  const payroll = estimate(d);
  const active = d.players
    .filter((p) => p.team === id)
    .sort((a, b) => b.salary - a.salary);
  const signed = active.filter((p) => p.statusCode === 0 && p.term > 0);
  const expiring = signed.filter((p) => p.term === 1);
  const space =
    capEnabled && cap !== null && payroll !== null ? cap - payroll : null;
  const chart = Array.from(
    { length: Math.min(8, Math.max(1, ...signed.map((p) => p.term))) },
    (_, i) => {
      const players = signed.filter((p) => p.term > i);
      return {
        year: i ? "Year " + (i + 1) : "Current",
        salary: sum(players),
        count: players.length,
      };
    },
  );
  function list(players: Player[]) {
    return players.length ? (
      players.map((p) => (
        <button
          key={p.offset}
          className="person"
          onClick={() => browse(id ?? undefined, p)}
        >
          <span>{p.position}</span>
          <strong>
            <Avatar p={p} />
            {p.name}
          </strong>
          <span>{p.term} yr</span>
          {dollars(p.salary)}
        </button>
      ))
    ) : (
      <p>No matching contracts</p>
    );
  }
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
  const last = completed[0];
  const goalieLeader = d.players.flatMap((player) => player.stats.filter((stat) =>
    stat.goalie && stat.team === id && stat.league === 0 && stat.year === d.overview.year &&
    stat.game_type === (preseason ? 9 : 0) && stat.values.save_pct != null &&
    (stat.values.shots_against ?? 0) > 0).map((stat) => ({ player, stat })))
    .sort((a, b) => b.stat.values.save_pct! - a.stat.values.save_pct! ||
      (b.stat.values.shots_against ?? 0) - (a.stat.values.shots_against ?? 0))[0];
  const preRecord = { wins: 0, losses: 0, otl: 0 };
  if (preseason)
    for (const game of completed) {
      const r = game.result!;
      const won = game.teams[0] === id ? r.home > r.away : r.away > r.home;
      if (won) preRecord.wins++;
      else if (r.finish === "OT" || r.finish === "SO") preRecord.otl++;
      else preRecord.losses++;
    }
  const leaders = d.players
    .flatMap((player) =>
      player.stats
        .filter(
          (s) =>
            !s.goalie &&
            s.year === d.overview.year &&
            s.team === id &&
            s.league === 0 &&
            s.game_type === (preseason ? 9 : 0) &&
            s.values.points != null &&
            (s.values.gp ?? 0) > 0,
        )
        .map((s) => ({ player, points: s.values.points!, games: s.values.gp, goals: s.values.goals, assists: s.values.assists })),
    )
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);
  const panels = [
    <Schedule data={d} />,
    <><Standings data={d} browse={browse} /><p>Tied on points? Blue Line compares fewer games played, regulation wins, regulation plus overtime wins, total wins, head-to-head results, goal differential and goals scored.</p></>,
    <Injuries data={d} browse={browse} />,
    <Transactions data={d} />,
    <>
      <p>
        Current roster salaries by remaining term · excludes future signings
      </p>
      <ResponsiveContainer width="100%" height={190}>
        <BarChart
          data={chart}
          margin={{ top: 15, right: 10, left: 0, bottom: 0 }}
        >
          <CartesianGrid vertical={false} stroke="#26394b" />
          <XAxis dataKey="year" tick={{ fill: "#acc4dc", fontSize: 12 }} />
          <YAxis
            width={54}
            tickFormatter={(v) => "$" + v / 1e6 + "M"}
            tick={{ fill: "#acc4dc", fontSize: 12 }}
          />
          <Tooltip
            cursor={{ fill: "#19354b" }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <section className="p-3">
                  {payload[0].payload.count} contracts ·{" "}
                  {dollars(payload[0].payload.salary)}
                </section>
              ) : null
            }
          />
          <Bar
            dataKey="salary"
            fill="#71cff8"
            radius={[5, 5, 0, 0]}
            maxBarSize={48}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </>,
    <>
      {[
        ["Forwards", "C", "LW", "RW"],
        ["Defence", "LD", "RD"],
        ["Goaltenders", "G"],
      ].map(([name, ...positions]) => {
        const group = active.filter((p) => positions.includes(p.position));
        return (
          <div className="depth" key={name}>
            <strong>{name}</strong>
            <span>{group.length} players</span>
            {dollars(sum(group))}
          </div>
        );
      })}
      <div className="flex gap-2 mt-4 flex-wrap">
        <button onClick={() => browse(id)}>NHL roster ↗</button>
        {affiliate !== null && (
          <button onClick={() => browse(affiliate)}>
            {d.teams[affiliate]} ↗
          </button>
        )}
      </div>
    </>,
    <>
      <p>
        {expiring.length} with one year left · {dollars(sum(expiring))} in
        annual salary
      </p>
      {list(expiring)}
    </>,
    <>
      <p>Five largest annual salaries on this roster</p>
      {list(signed.slice(0, 5))}
    </>,
    <>
      <p>
        NHL {preseason ? "preseason" : "regular season"} · Points with this club
      </p>
      {leaders.length ? (
        leaders.map(({ player, points, games }) => (
          <button
            className="person"
            key={player.offset}
            onClick={() => browse(id, player)}
          >
            <span>{player.position}</span>
            <strong>
              <Avatar p={player} />
              {player.name}
            </strong>
            <span>{games} GP</span>
            {points} PTS
          </button>
        ))
      ) : (
        <p>
          {d.statsError
            ? "Statistics unavailable for this save."
            : "No scoring lines recorded yet."}
        </p>
      )}
    </>,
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
    </>,
  ];
  const next = [...d.overview.season.games]
    .sort((a, b) => a.day.localeCompare(b.day))
    .find(
      (g) =>
        g.teams.includes(id) && !g.result && g.day >= (simulationDate || ""),
    );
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
      {last?.result && (
        <p className="lastResult">
          Last result · {last.day} ·{" "}
          {d.teams[last.teams[0] === id ? last.teams[1] : last.teams[0]]} ·{" "}
          <strong data-outcome={outcome(last, id)}>{score(last.result, last.teams[0] === id)}</strong>
        </p>
      )}
      <div className="dashboard-highlights">
      {next && (
        <div className="nextGame">
          <div className="matchup-clubs">
            <MatchupClub d={d} team={next.teams[1]} side="Away" />
            <div className="matchup-date"><small>Next game</small><time>{next.day}</time><span>{next.preseason ? "Preseason" : "Regular season"}</span></div>
            <MatchupClub d={d} team={next.teams[0]} side="Home" />
          </div>
          <MatchupLeaders d={d} teamIds={[next.teams[1], next.teams[0]]} gameType={next.preseason ? 9 : 0} league={0} browse={browse} />
        </div>
      )}
      <div className="dashboard-performers">
      {leaders[0] && (
        <button className="dashboard-performer" onClick={() => browse(id, leaders[0].player)}>
          <Avatar p={leaders[0].player} />
          <small>Team scoring leader</small>
          <strong>{leaders[0].player.name}</strong>
          <span>{leaders[0].goals ?? "—"} G · {leaders[0].assists ?? "—"} A · {leaders[0].points} P</span>
        </button>
      )}
      {goalieLeader && <button className="dashboard-performer" onClick={() => browse(id, goalieLeader.player)}>
        <Avatar p={goalieLeader.player} />
        <small>Best save percentage</small><strong>{goalieLeader.player.name}</strong>
        <span>{(100 * goalieLeader.stat.values.save_pct!).toFixed(1)}% SV · {goalieLeader.stat.values.shots_against} SA</span>
      </button>}
      </div>
      </div>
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
      <section className="summary">
        {[
          ["Est. team hit", dollars(payroll)],
          ["Salary cap", capEnabled === false ? "Disabled" : dollars(cap)],
          ["Est. cap space", dollars(space)],
          ["NHL roster", active.length + " players"],
        ].map(([label, value]) => (
          <div key={label}>
            <p>{label}</p>
            <h2>{value}</h2>
          </div>
        ))}
        {capEnabled && cap && payroll !== null && (
          <div className="col-span-4">
            <div className="meter">
              <div
                style={{ width: Math.min(100, (100 * payroll) / cap) + "%" }}
              />
            </div>
            <div className="flex justify-between">
              <span>Floor {dollars(floor)}</span>
              <span>
                {((100 * payroll) / cap).toFixed(1)}% before retention, buyouts
                and accrual
              </span>
            </div>
          </div>
        )}
      </section>
      <div className="overview-actions">
        <WorkspaceDialog label="Planning backup"><PlanningBackup /></WorkspaceDialog>
        {multiplayer && <WorkspaceDialog label="GM inbox"><GMInbox key={d.version} d={d} open={(p) => browse(p.team, p)} /></WorkspaceDialog>}
        {next && <WorkspaceDialog label="Matchup report">
          <MatchupReport d={d} game={next} browse={browse} />
        </WorkspaceDialog>}
        <WorkspaceDialog label="Roster outlook"><RosterOutlook d={d} open={(p) => browse(p.team, p)} /></WorkspaceDialog>
        <WorkspaceDialog label="Customize overview"><div className="flex flex-wrap gap-5">
          {widgets.map((w) => (
            <label key={w}>
              <input
                type="checkbox"
                checked={!hidden.includes(w)}
                onChange={() => {
                  const next = hidden.includes(w)
                    ? hidden.filter((x) => x !== w)
                    : [...hidden, w];
                  setHidden(next);
                  localStorage.setItem("hiddenWidgets", JSON.stringify(next));
                }}
              />{" "}
              {w}
            </label>
          ))}
        </div></WorkspaceDialog>
      </div>
      <div className="overview-report-grid">
        {widgets.map((w, i) =>
          hidden.includes(w) ? null : (
            <div className="overview-report" key={w}>
              <WorkspaceDialog label={w} detail={[
                next ? next.day : "Game calendar",
                record && "points" in record ? `${record.points} points` : "League table",
                `${active.filter((p) => p.injury).length} injured on NHL roster`,
                "Activity history",
                "Salary by season",
                `${active.length} NHL players`,
                `${expiring.length} ending this season`,
                "Club payroll",
                leaders[0]?.player.name ?? "Club scoring",
                "Followed players",
              ][i]}>{panels[i]}</WorkspaceDialog>
            </div>
          ),
        )}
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
function MatchupLeaders({ d, teamIds, league, gameType, browse }: {
  d: League; teamIds: number[]; league: number; gameType: number; browse: BrowsePlayer;
}) {
  const pool = d.players.flatMap((player) => player.stats.filter((s) =>
    !s.goalie && s.year === d.overview.year && s.league === league &&
    s.game_type === gameType && teamIds.includes(s.team) && (s.values.gp ?? 0) > 0
  ).map((stat) => ({ player, stat })));
  return <div className="matchup-leaders" aria-label="Scoring leaders">
    {[["points", "Points"], ["goals", "Goals"], ["assists", "Assists"]].map(([key, label]) => (
      <div className="matchup-leader-row" key={key}>
        {teamIds.map((team, index) => {
          const leader = pool.filter(({ stat }) => stat.team === team && stat.values[key] != null)
            .sort((a, b) => b.stat.values[key]! - a.stat.values[key]! || a.player.name.localeCompare(b.player.name))[0];
          return <React.Fragment key={team}>
            {index === 1 && <small className="matchup-metric">{label}</small>}
            {leader ? <button onClick={() => browse(team, leader.player)}>
              <Avatar p={leader.player} /><span>{leader.player.name}</span><b>{leader.stat.values[key]}</b>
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
