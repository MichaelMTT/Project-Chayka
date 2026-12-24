import { useState, type ReactNode } from "react";
import type { League, Player } from "../types";
import { clubGames, filterStats } from "../models/cardModel.mjs";

export function CardStats({
  d,
  p,
  categories,
  seasonName,
  children,
}: {
  d: League;
  p: Player;
  categories: Record<number, string>;
  seasonName: (year: number) => string;
  children: (lines: Player["stats"]) => ReactNode;
}) {
  const [year, setYear] = useState(""),
    [stage, setStage] = useState(""),
    [view, setView] = useState("Full stats");
  const years = [...new Set(p.stats.map((s) => s.year))].sort((a, b) => b - a);
  const stages = [...new Set(p.stats.map((s) => s.game_type))].sort(
    (a, b) => a - b,
  );
  const lines = filterStats(p.stats, year, stage);
  return (
    <section className="pc-stats">
      <div className="pc-filters">
        <h2>Season statistics</h2>
        <select
          aria-label="Season year"
          value={year}
          onChange={(e) => setYear(e.target.value)}
        >
          <option value="">All seasons</option>
          {years.map((y) => (
            <option value={y} key={y}>
              {seasonName(y)}
            </option>
          ))}
        </select>
        <select
          aria-label="Season type"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
        >
          <option value="">All types</option>
          {stages.map((k) => (
            <option value={k} key={k}>
              {categories[k] ?? "Type " + k}
            </option>
          ))}
        </select>
        <select
          aria-label="Statistics view"
          value={view}
          onChange={(e) => setView(e.target.value)}
        >
          <option>Full stats</option>
          <option>Game logs</option>
        </select>
      </div>
      {!lines.length ? (
        <p role="status">
          {p.stats.length
            ? "No lines match these filters."
            : d.statsError
              ? "Stats unavailable"
              : "No season lines for this player."}
        </p>
      ) : view === "Full stats" ? (
        children(lines)
      ) : (
        <ClubResults d={d} lines={lines} />
      )}
    </section>
  );
}

function ClubResults({ d, lines }: { d: League; lines: Player["stats"] }) {
  const games = clubGames(d, lines);
  return (
    <>
      <p>
        Individual appearances and box scores are unavailable.{" "}
        {games.length > 0 &&
          "Club results include games the player may have missed or played for another team."}
      </p>
      {games.length ? (
        <div className="sheet">
          <table>
            <caption>Current NHL season · club results only</caption>
            <thead>
              <tr>
                {["Date", "Type", "Away", "Score", "Home", "Finish"].map(
                  (k) => (
                    <th key={k}>{k}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {games.map((g, i) => {
                const [home, away] = g.teams,
                  r = g.result!;
                return (
                  <tr key={i}>
                    <td>{g.day}</td>
                    <td>{g.preseason ? "Preseason" : "Regular"}</td>
                    <td>{d.teams[away]}</td>
                    <td>
                      {r.away} – {r.home}
                    </td>
                    <td>{d.teams[home]}</td>
                    <td>{r.finish}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No verified club results for this selection.</p>
      )}
    </>
  );
}
