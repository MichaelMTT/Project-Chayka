import { useState } from "react";
import type { League, Player } from "./main";
type Props = { data: League; browse: (team: number, p?: Player) => void };
function stamp(day: string | null) {
  return day
    ? new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Unavailable";
}
export function Schedule({ data: d }: { data: League }) {
  const [mode, set] = useState("Next");
  const games = d.overview.season.games.filter((g) =>
    g.teams.includes(d.controlledTeam!),
  );
  if (!games.length) return <p>Schedule unavailable for this layout.</p>;
  const visible = games.filter(
    (g) =>
      mode === "All" ||
      (mode === "Next"
        ? g.day >= (d.overview.simulationDate || "")
        : mode === "Preseason"
          ? g.preseason
          : !g.preseason),
  );
  return (
    <>
      <div className="seasonHead">
        <p>{games.length} games · dates inferred</p>
        <select
          aria-label="Schedule range"
          value={mode}
          onChange={(e) => set(e.target.value)}
        >
          {["Next", "All", "Preseason", "Regular season"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <div className="scrollbox">
        {visible.map((g) => (
          <div className="fixture" key={g.day}>
            <time>{stamp(g.day)}</time>
            <strong>
              {d.teams[g.teams.find((t) => t !== d.controlledTeam)!]}
            </strong>
            <span>{g.preseason ? "Preseason" : "Regular"}</span>
          </div>
        ))}
        {!visible.length && <p>No matching dates.</p>}
      </div>
    </>
  );
}
export function Standings({ data: d, browse }: Props) {
  const s = d.overview.season;
  if (!s.openingTeams.length)
    return (
      <p>
        Live standings unavailable. Completed game results have not been mapped.
      </p>
    );
  return (
    <>
      <p>
        Regular season starts {stamp(s.regularStart)} · opening records derived
        from schedule
      </p>
      <div className="scrollbox">
        <table>
          <thead>
            <tr>
              <th>Team</th>
              <th>GP</th>
              <th>W–L–OTL</th>
              <th>PTS</th>
            </tr>
          </thead>
          <tbody>
            {[...s.openingTeams]
              .sort(
                (a, b) =>
                  Number(b === d.controlledTeam) -
                    Number(a === d.controlledTeam) ||
                  d.teams[a].localeCompare(d.teams[b]),
              )
              .map((t) => (
                <tr
                  key={t}
                  className={t === d.controlledTeam ? "selected" : ""}
                >
                  <td>
                    <button onClick={() => browse(t)}>{d.teams[t]}</button>
                  </td>
                  <td>0</td>
                  <td>0–0–0</td>
                  <td>0</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
const types: Record<number, string> = {
  7: "Upper body",
  17: "Muscle tear",
  20: "Hip pain",
  38: "Broken toe",
};
export function Injuries({ data: d, browse }: Props) {
  const [all, set] = useState(false);
  const players = d.players.filter(
    (p) =>
      all || p.team === d.controlledTeam || p.team === d.overview.affiliate,
  );
  const injured = players.filter((p) => p.injury);
  return (
    <>
      <div className="seasonHead">
        <p>{players.length.toLocaleString()} player records checked</p>
        <button onClick={() => set(!all)}>
          {all ? "Organization" : "All teams"}
        </button>
      </div>
      <div className="scrollbox">
        {injured.length ? (
          injured.map((p) => (
            <button
              key={p.offset}
              className="event"
              onClick={() => browse(p.team, p)}
            >
              <strong>
                {p.name} · {d.teams[p.team]}
              </strong>
              <br />
              {types[p.injury!.kind] || "Type " + p.injury!.kind} ·{" "}
              {p.injury!.days} days left · Return {stamp(p.injury!.back)}
            </button>
          ))
        ) : (
          <p>No injury flags found.</p>
        )}
      </div>
    </>
  );
}
export function Transactions({ data: d }: { data: League }) {
  return (
    <>
      <p>Roster changes between imports · game transaction log unavailable</p>
      {!d.baseline ? (
        <p>
          Baseline saved. Reload this slot after a roster move to compare team
          assignments.
        </p>
      ) : (
        <div className="scrollbox">
          <p>Compared with {stamp(d.baseline)}</p>
          {d.moves.length ? (
            d.moves.map((m, i) => (
              <div key={i} className="event">
                <strong>{m.name}</strong> · {m.before} → {m.after}
              </div>
            ))
          ) : (
            <p>No team changes detected for matched players.</p>
          )}
        </div>
      )}
    </>
  );
}
