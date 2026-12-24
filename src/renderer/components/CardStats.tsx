import { useState, type ReactNode } from "react";
import type { League, Player } from "../types";
import { useSort, type Column } from "./SortHeading";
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
          <option>Club results</option>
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

type ClubGame = ReturnType<typeof clubGames>[number];
const gameColumns = (d: League): Column<ClubGame>[] => [
  { key: "day", label: "Date", value: (g) => g.day },
  { key: "stage", text: true, label: "Type", value: (g) => (g.preseason ? "Preseason" : "Regular") },
  { key: "away", text: true, label: "Away", value: (g) => d.teams[g.teams[1]] },
  { key: "score", label: "Score", value: (g) => g.result!.home + g.result!.away },
  { key: "home", text: true, label: "Home", value: (g) => d.teams[g.teams[0]] },
  { key: "finish", label: "Finish", value: (g) => g.result!.finish },
];
function ClubResults({ d, lines }: { d: League; lines: Player["stats"] }) {
  const { rows, headings } = useSort(clubGames(d, lines), gameColumns(d));
  if (!rows.length) return <p>No finished NHL games for this selection.</p>;
  return <>
    <p>Games this player’s club has finished this season. The player may have missed some. Open a game in Results for its box score.</p>
    <div className="sheet"><table><thead><tr>{headings}</tr></thead><tbody>
      {rows.map((g) => <tr key={g.day + g.teams}>{gameColumns(d).map((c) => <td key={c.key}>{c.key === "score" ? `${g.result!.away}–${g.result!.home}` : String(c.value(g))}</td>)}</tr>)}
    </tbody></table></div>
  </>;
}
