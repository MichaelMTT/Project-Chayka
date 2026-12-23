import { outcome } from "./feedback.mjs";
import { Injuries } from "./InjuryReport";
import { PlanningBackup } from "./PlanningBackup";
import { GMInbox } from "./GMInbox";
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
  const [editing, edit] = useState(false);
  const watch = useWatchlist(d);
  const id = d.controlledTeam;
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
        .map((s) => ({ player, points: s.values.points!, games: s.values.gp })),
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
    <main className="dashboard">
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
      {next && (
        <div className="nextGame">
          <small>Next game</small>
          <Crest
            d={d}
            team={next.teams[0] === id ? next.teams[1] : next.teams[0]}
          />
          <strong>
            {next.teams[0] === id ? "vs" : "@"}{" "}
            {d.teams[next.teams[0] === id ? next.teams[1] : next.teams[0]]}
          </strong>
          <span>{next.day}</span>
        </div>
      )}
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
      <PlanningBackup />
      <GMInbox key={d.version} d={d} open={(p) => browse(p.team, p)} />
      <RosterOutlook d={d} open={(p) => browse(p.team, p)} />
      <div className="flex justify-between items-center my-4">
        <small>FRANCHISE OVERVIEW</small>
        <button onClick={() => edit(!editing)}>
          {editing ? "Done" : "Customize"}
        </button>
      </div>
      {editing && (
        <div className="flex flex-wrap gap-5 mb-4">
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
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 items-start">
        {widgets.map((w, i) =>
          hidden.includes(w) ? null : (
            <section key={w} className="p-5 min-w-0">
              <h3>{w}</h3>
              {panels[i]}
            </section>
          ),
        )}
      </div>
    </main>
  );
}
