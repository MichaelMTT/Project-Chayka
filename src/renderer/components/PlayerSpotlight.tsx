import type { CSSProperties, ReactNode } from "react";
import { groups, ratingColor } from "../models/cardModel.mjs";
import { clubField } from "../models/clubColors.mts";
import { ordinal } from "../models/boxScore.mts";
import { age, cash, fmt, leagues, pos, signed } from "../models/format";
import type { League, Player, Stat } from "../types";
import { TeamHubLink } from "../pages/TeamHub";
import { Abilities } from "./Abilities";
import { Avatar, Crest } from "./Artwork";
import { FitName } from "./FitName";

const skaterTiles = [["gp", "GP"], ["goals", "Goals"], ["assists", "Assists"], ["points", "Points"]];
const goalieTiles = [["gp", "GP"], ["wins", "Wins"], ["save_pct", "Save %"], ["gaa", "GAA"]];
export const decimal = (key: string, value: number | null) =>
  key === "save_pct" && value != null ? value.toFixed(3).replace(/^0/, "") : fmt(key, value);

export const seasonLine = (d: League, p: Player) => {
  const lines = p.stats.filter((s) => s.year === d.overview.year && s.team === p.team);
  return lines.find((s) => s.game_type === 0) ?? lines.find((s) => s.game_type === 9);
};

/** Where a stat line places among everyone in the same league and stage. */
function standing(d: League, line: Stat, key: string) {
  const value = line.values[key];
  if (value == null || !(line.values.gp ?? 0)) return null;
  const least = key === "save_pct" ? (line.values.gp ?? 0) : 1;
  let place = 1;
  for (const p of d.players) for (const s of p.stats)
    if (s.league === line.league && s.year === line.year && s.game_type === line.game_type && s.goalie === line.goalie
      && (s.values.gp ?? 0) >= least && (s.values[key] ?? -Infinity) > value) place++;
  return place;
}

/** The card beside every player table. It follows the row under the pointer. */
export function PlayerSpotlight({ d, p, line = seasonLine(d, p), open, detail, children }: {
  d: League; p: Player; line?: Stat; open: (p: Player) => void; detail?: ReactNode; children?: ReactNode;
}) {
  const club = d.teams[line?.team ?? p.team] ?? "Unassigned", b = p.bio, goalie = p.position === "G";
  const league = line && leagues[line.league];
  const key = goalie ? "save_pct" : "points", place = line && league ? standing(d, line, key) : null;
  const years = age(p, d);
  const facts: [string, ReactNode][] = [
    ["Age", years], ["Height", b.height?.match(/\((.+)\)/)?.[1] ?? b.height], ["Weight", b.weight?.match(/\((.+)\)/)?.[1] ?? b.weight],
    [goalie ? "Catches" : "Shoots", b.hand], ["Potential", b.potential], ["Style", b.style],
    ["Contract", signed(p) ? (p.salary > 0 ? `${cash(p.salary)}, ${p.term} yr` : `${p.term} yr`) : p.statusCode === 1 ? "Unsigned" : null],
    ["Drafted", b.draft?.replace(" · Round ", ", round ").replace(" · Pick ", ", pick ")],
  ];
  return <aside className="spotlight" aria-label="Player card" style={{ "--spot": clubField(club) } as CSSProperties}>
    <div className="spot-hero">
      <Crest d={d} team={line?.team ?? p.team} />
      <Avatar p={p} large key={p.offset} />
      <div>
        <span>{club}</span>
        <h2><FitName name={p.name} /></h2>
        <p>{pos(p)}{b.number != null && <b>#{b.number}</b>}{p.injury && <b>Injured</b>}</p>
      </div>
      <strong aria-label="Overall">{b.overall ?? "—"}</strong>
    </div>
    <div className="spot-season">
      {(goalie ? goalieTiles : skaterTiles).map(([k, label]) => <div key={k}><b>{decimal(k, line?.values[k] ?? null)}</b><span>{label}</span></div>)}
    </div>
    <p className="spot-place">{!line ? "No games this season"
      : <>{[league, line.game_type === 9 ? "preseason" : line.game_type === 4 ? "playoffs" : "regular season"].filter(Boolean).join(" ")}
        {place && place <= 100 && <b>{ordinal(place)} in {goalie ? "save percentage" : "points"}</b>}</>}</p>
    <div className="spot-actions">
      {children}
      <button className="primary" onClick={() => open(p)}>Full profile</button>
      <TeamHubLink d={d} team={line?.team ?? p.team} open={open} />
    </div>
    {detail}
    <div className="spot-skills">{groups(b.attributes, goalie).axes.map((a) => <div key={a.label}>
      <span>{a.label}</span><i><i style={{ width: Math.max(0, ((a.average ?? 40) - 40) / 59 * 100) + "%", background: a.average == null ? undefined : ratingColor(a.average) }} /></i><b>{a.average ?? "—"}</b>
    </div>)}</div>
    <dl className="spot-facts">{facts.filter(([, v]) => v != null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {!!p.file.abilities?.length && <Abilities p={p} />}
  </aside>;
}
