import { Crest } from "./Artwork";
import { useState } from "react";
import type { League, Player } from "../types";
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
        ? !g.result && g.day >= (d.overview.simulationDate || "")
        : mode === "Results"
          ? !!g.result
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
          {["Next", "Results", "All", "Preseason", "Regular season"].map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
      </div>
      <div className="scrollbox">
        {visible.map((g) => (
          <div className="fixture" key={g.day}>
            <time>{stamp(g.day)}</time>
            <strong>
              {g.teams[0] === d.controlledTeam ? "vs " : "@ "}
              {d.teams[g.teams.find((t) => t !== d.controlledTeam)!]}
            </strong>
            <span>
              {g.result
                ? score(g.result, g.teams[0] === d.controlledTeam)
                : g.preseason
                  ? "Preseason"
                  : "Regular"}
            </span>
          </div>
        ))}
        {!visible.length && <p>No matching dates.</p>}
      </div>
    </>
  );
}
export function score(
  r: { home: number; away: number; finish: string },
  home: boolean,
) {
  const [a, b] = home ? [r.home, r.away] : [r.away, r.home];
  return (
    (a > b ? "W " : "L ") +
    a +
    "–" +
    b +
    (r.finish === "REG" ? "" : " " + r.finish)
  );
}
export function Standings({ data: d, browse }: Props) {
  const s = d.overview.season;
  const own = s.records.find((r) => r.team === d.controlledTeam);
  if (!own)
    return <p>Standings unavailable. The results could not be verified.</p>;
  return (
    <>
      <p>
        Regular season · {own.wins}–{own.losses}–{own.otl} · {own.points} pts · {own.gf} GF /{" "}
        {own.ga} GA
      </p>
      <div className="scrollbox">
        <table>
          <thead>
            <tr>
              <th>NHL</th>
              <th>GP</th>
              <th>W–L–OTL</th>
              <th>PTS</th>
              <th>RW</th>
              <th>ROW</th>
            </tr>
          </thead>
          <tbody>
            {s.records.map((t) => (
              <tr
                key={t.team}
                className={t.team === d.controlledTeam ? "selected" : ""}
              >
                <td>
                  <button className="standClub" onClick={() => browse(t.team)}>
                    <Crest d={d} team={t.team} />
                    {d.teams[t.team]}
                  </button>
                </td>
                <td>{t.wins + t.losses + t.otl}</td>
                <td>
                  {t.wins}–{t.losses}–{t.otl}
                </td>
                <td>{t.points}</td>
                <td>{t.rw}</td>
                <td>{t.row}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Calculated from regular-season scores. Tied teams may appear in a
        different order in-game.
      </p>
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
              {types[p.injury!.kind] || "Diagnosis unconfirmed"} ·{" "}
              {p.injury!.days} days stored · Estimated return{" "}
              {stamp(p.injury!.back)}
            </button>
          ))
        ) : (
          <p>No injury flags found.</p>
        )}
      </div>
    </>
  );
}
export function Transactions({ data: d, leagueToggle = false }: { data: League; leagueToggle?: boolean }) {
  const [scope, setScope] = useState("My club");
  const activity = d.activity?.filter((entry) => scope === "League" ||
    [entry.source, entry.destination].includes(d.controlledTeam!));
  return (
    <>
      {leagueToggle && <div className="tools" role="group" aria-label="Transaction scope">
        {["My club", "League"].map((value) => <button key={value} aria-pressed={value === scope} onClick={() => setScope(value)}>{value}</button>)}
      </div>}
      <p>Saved activity · player trades and call-ups</p>
      <div className="scrollbox">
        {d.activity === null ? (
          <p>Activity feed unavailable.</p>
        ) : activity?.length ? (
          activity
            .map((m, i) => (
              <div className="event" key={i}>
                <strong>{m.name}</strong> · {m.kind} · {stamp(m.day)}
                <br />
                {d.teams[m.source]} → {d.teams[m.destination]}
              </div>
            ))
        ) : (
          <p>No matching entries in the saved feed.</p>
        )}
      </div>
      <h3>Roster comparison</h3>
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
