import { viewerKnowledge, visibleOverall } from "../franchise/viewerKnowledge.mts";
import { ageOf, overall, seasonLabel, shortDate } from "../franchise/core.mts";
import { draftDay, movedInAll, peakYears, type PeakYear } from "../franchise/peaks.mts";
import type { League, Player } from "../franchise/types.mts";
import { nameCol, span } from "./bits";
import { FilterTable } from "./Filters";
import type { Col } from "./Table";

const by = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
const sentence = (notes: string[]) => {
  const text = notes.join(", ");
  return text && text[0].toUpperCase() + text.slice(1);
};
/** A player's path: what staff expected each year, and what they saw in the season before */
export function PeakList({ l, p }: { l: League; p: Player }) {
  const years = peakYears(l, p),
    first = draftDay(l, p);
  return (
    <ol className="fx-peaks">
      {[...years].reverse().map((y) => (
        <li key={y.season}>
          <span>{seasonLabel(y.season)}</span>
          <b>{span(y.range)}</b>
          <small>
            {[
              y.overall !== null && `Overall ${y.overall}`,
              `${y.confidence.toLowerCase()} confidence`,
              y.moved && `estimate ${by(y.moved)}`,
            ]
              .filter(Boolean)
              .join(", ")}
            .{y.notes.length > 0 && ` Season before: ${y.notes.join(", ")}.`}
          </small>
        </li>
      ))}
      {first && (
        <li>
          <span>Draft day</span>
          <b>{span([first[1], first[2]])}</b>
          <small>
            {shortDate(first[0])} {first[0].slice(0, 4)}, {first[3].toLowerCase()} confidence.
          </small>
        </li>
      )}
    </ol>
  );
}
/** Seasons beside each other in the table */
const SHOWN = 5;
type Line = { p: Player; years: PeakYear[] };
/** Every young player of the club, with the estimate of each camp in its own column */
export function PeakTable({ l, list }: { l: League; list: Player[] }) {
  const rows = list
    .map((p) => ({ p, years: viewerKnowledge(l, p) ? [] : peakYears(l, p) }))
    .filter((r) => r.years.length || draftDay(l, r.p));
  const seasons = [...new Set(rows.flatMap((r) => r.years.map((y) => y.season)))]
    .sort((a, b) => a - b)
    .slice(-SHOWN);
  const at = (r: Line, season: number) => r.years.find((y) => y.season === season);
  const cols: Col<Line>[] = [
    nameCol(l),
    { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
    { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
    {
      key: "ovr",
      label: "OVR",
      title: "Overall now",
      value: (r) => visibleOverall(l, r.p),
      show: (r) => viewerKnowledge(l, r.p)?.label ?? overall(r.p),
    },
    {
      key: "draft",
      label: "Draft day",
      title: "What your scouts saw on draft day, for players you drafted",
      value: (r) => {
        const d = draftDay(l, r.p);
        return d ? d[1] + d[2] : null;
      },
      show: (r) => {
        const d = draftDay(l, r.p);
        return d ? span([d[1], d[2]]) : "—";
      },
    },
    ...seasons.map((season): Col<Line> => ({
      key: String(season),
      label: seasonLabel(season),
      title: `The potential your staff expected at training camp ${season}`,
      value: (r) => {
        const y = at(r, season);
        return y ? y.range[0] + y.range[1] : null;
      },
      show: (r) => {
        const y = at(r, season);
        if (!y) return "—";
        return (
          <span
            title={[
              y.overall !== null && `Overall ${y.overall}`,
              `${y.confidence} confidence`,
              sentence(y.notes),
            ]
              .filter(Boolean)
              .join(". ")}
          >
            {span(y.range)}
          </span>
        );
      },
    })),
    {
      key: "moved",
      label: "Since",
      title: "How far the middle of the estimate has moved since the first one kept",
      value: (r) => movedInAll(r.years),
      show: (r) => {
        const n = movedInAll(r.years);
        return n === null ? "—" : by(n);
      },
    },
  ];
  return (
    <FilterTable<Line>
      label="Development history"
      rows={rows}
      id={(r) => r.p.id}
      sort={{ key: seasons.length ? String(seasons.at(-1)) : "draft", dir: -1 }}
      cols={cols}
      empty="Your staff write down their estimates at every training camp. The first ones come at the next camp."
    />
  );
}
