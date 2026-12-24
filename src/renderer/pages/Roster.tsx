import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Avatar, Crest } from "../components/Artwork";
import { Backdrop } from "../components/ClubWall";
import { FitName } from "../components/FitName";
import { NativeBatch } from "../components/Native";
import { Filters, search } from "../components/PlayerFilters";
import { decimal, PlayerSpotlight, seasonLine } from "../components/PlayerSpotlight";
import { useSort, type Column } from "../components/SortHeading";
import { editing } from "../components/Transaction";
import { useTablePages } from "../components/WorkspacePanels";
import { clubField } from "../models/clubColors.mts";
import { age, ceiling, matches, pos, signed } from "../models/format";
import { shortDay } from "../models/matchStyle";
import { nameParts } from "../models/nhlClubs.mjs";
import { useClubView } from "../state/clubView";
import { useFlip } from "../state/motion";
import { assigned, usePlan } from "../state/rosterPlan";
import { useSpotlight } from "../state/spotlight";
import type { Player, Props } from "../types";
import { TeamHubLink } from "./TeamHub";

const positions: [string, string][] = [["LW", "Left wing"], ["C", "Centre"], ["RW", "Right wing"], ["LD", "Left defence"], ["RD", "Right defence"], ["G", "Goalies"]];
const views = ["Depth chart", "Full list", "Injured", "Unsigned", "Other rights"] as const;
const mean = (values: (number | null | undefined)[]) => {
  const known = values.filter((v) => v != null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
};

/** Who the organization has. Lines, trades and deals are handled in Front office and Contracts. */
export function Roster({ d, open }: Props) {
  const { plan, update } = usePlan(d);
  const level = useClubView((s) => s.level);
  const [view, show] = useState<(typeof views)[number]>("Depth chart");
  const [q, setQ] = useState("");
  const [position, setPosition] = useState("All positions");
  const [chart, capture] = useFlip<HTMLDivElement>();
  const id = d.controlledTeam, farm = d.overview.affiliate;
  const club = level === "NHL" ? id : farm;
  useEffect(() => setQ(""), [level, view]);

  const org = useMemo(() => d.players
    .filter((p) => p.owner === id || p.team === id || (farm !== null && p.team === farm))
    .sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0) || a.name.localeCompare(b.name)), [d, id, farm]);
  const on = (team: number | null) => org.filter((p) => team !== null && assigned(p, d, plan) === team);
  const lists: Record<(typeof views)[number], Player[]> = {
    "Depth chart": [...on(club), ...on(club === id ? farm : id)],
    "Full list": on(club),
    Injured: org.filter((p) => p.injury),
    Unsigned: org.filter((p) => p.owner === id && p.statusCode === 1),
    "Other rights": org.filter((p) => p.owner === id && p.statusCode !== 1 && p.team !== id && p.team !== farm),
  };
  const visible = lists[view].filter((p) => matches(p.name, q) && (view === "Depth chart" || position === "All positions" || p.position === position));
  const columns: Column<Player>[] = [
    { key: "name", label: "Player", value: (p) => p.name },
    { key: "position", label: "Pos", value: (p) => p.position },
    { key: "overall", label: "OVR", value: (p) => p.bio.overall },
    { key: "potential", label: "Potential", value: (p) => ceiling(p.bio.potential) },
    { key: "age", label: "Age", value: (p) => age(p, d) },
    { key: "morale", label: "Morale", value: (p) => p.file.morale?.overall },
    ...(view === "Full list" ? [] : [{ key: "team", text: true, label: "Club", value: (p: Player) => d.teams[p.team] }]),
    ...(view === "Injured" ? [{ key: "back", label: "Back", value: (p: Player) => p.injury?.back }] : []),
    { key: "gp", label: "GP", value: (p) => seasonLine(d, p)?.values.gp },
    { key: "points", label: "PTS", title: "Points. Goalies show save percentage.", value: (p) => p.position === "G" ? null : seasonLine(d, p)?.values.points },
  ];
  const { rows, sort, headings } = useSort(visible, columns, { key: "overall", dir: -1 });
  const pages = useTablePages(rows, JSON.stringify([view, level, q, position, sort]));
  const { current, row } = useSpotlight(view === "Depth chart" ? visible : pages.rows, open);
  if (id === null || club === null) return <main className="work">This save has no controlled club.</main>;

  const moves = org.filter((p) => plan[p.playerId] && assigned(p, d, plan) !== p.team)
    .map((p) => ({ offset: p.offset, playerId: p.playerId, values: { roster_team: assigned(p, d, plan)! } }));
  const movable = (p: Player) => farm !== null && signed(p) && p.owner === id && (p.team === id || p.team === farm);
  function move(p: Player) {
    const target = assigned(p, d, plan) === id ? "AHL" : "NHL";
    const next = { ...plan };
    if ((p.team === id ? "NHL" : "AHL") === target) delete next[p.playerId];
    else next[p.playerId] = target;
    capture();
    update(next);
  }
  const roster = on(club), hurt = roster.filter((p) => p.injury).length;
  const mood = mean(roster.map((p) => p.file.morale?.overall)), years = mean(roster.map((p) => age(p, d)));
  const facts: [ReactNode, string][] = [
    [roster.length, "players"],
    [mean(roster.slice(0, 20).map((p) => p.bio.overall))?.toFixed(1) ?? "—", "average for the top 20"],
    [years?.toFixed(1) ?? "—", "average age"],
    [mood === null ? "—" : Math.round(mood), "team morale"],
    [hurt, "injured"],
  ];
  return <main className="work viewport-workspace roster-page">
    <div className="page-head roster-head" style={{ "--spot": clubField(d.teams[club]) } as CSSProperties}>
      <Crest d={d} team={club} />
      <div><h1>{nameParts(d.teams[club]).nickname} roster</h1></div>
      <dl>{facts.map(([value, label]) => <div key={label}><dd>{value}</dd><dt>{label}</dt></div>)}</dl>
    </div>
    <div className="tools">
      <div className="segmented" role="group" aria-label="Roster view">{views.filter((v) => v === view || lists[v].length).map((v) =>
        <button key={v} aria-pressed={view === v} onClick={() => show(v)}>{v}{!["Depth chart", "Full list"].includes(v) && " " + lists[v].length}</button>)}</div>
      {search(q, setQ)}
      {view !== "Depth chart" && <Filters label="Position" values={["All positions", ...positions.map(([key]) => key)]} value={position} set={setPosition} />}
      <TeamHubLink d={d} team={club} open={open} />
    </div>
    {moves.length > 0 && <div className="moves-bar">
      <p><b>{moves.length} planned move{moves.length === 1 ? "" : "s"}</b>
        {editing() ? "Your save changes only after you review and confirm." : "Your save has not changed. Turn on editing in Settings to apply this."} Waivers are not checked.</p>
      <button onClick={() => { capture(); update({}); }}>Clear moves</button>
      {editing() && <NativeBatch key={JSON.stringify(moves)} d={d} batch={moves} mode="roster" />}
    </div>}
    <div className="table-stage" data-club="true">
      <div className="stage-table">
        <Backdrop d={d} team={club} />
        {view === "Depth chart" ? <div className="depth-chart" ref={chart}>
          {[club, club === id ? farm : id].map((team) => team !== null && <section key={team} aria-label={d.teams[team] + " depth chart"}>
            <h2><Crest d={d} team={team} />{d.teams[team]}<span>{on(team).length}</span></h2>
            <div>{positions.map(([key, label]) => <div key={key}><h3>{label}</h3>
              {on(team).filter((p) => p.position === key).map((p) => <button key={p.offset} data-flip={p.playerId} data-moved={p.playerId in plan || undefined}
                data-dim={!!q.trim() && !matches(p.name, q) || undefined} {...row(p)}>
                <Avatar p={p} /><span><FitName name={p.name} /><small>{[age(p, d), p.injury ? "Injured" : p.bio.potential].filter(Boolean).join(", ")}</small></span><b>{p.bio.overall ?? "—"}</b>
              </button>)}
            </div>)}</div>
          </section>)}
        </div> : <>
          <section className="sheet viewport-sheet" ref={pages.sheet}>
            <table><thead><tr>{headings}</tr></thead><tbody>{pages.rows.map((p) => {
              const line = seasonLine(d, p)?.values, morale = p.file.morale?.overall;
              return <tr key={p.offset} {...row(p)}>
                <td><button><Avatar p={p} />{p.name}{p.injury && <small className="hurt">Injured</small>}</button></td>
                <td>{pos(p)}</td><td><b>{p.bio.overall ?? "—"}</b></td><td>{p.bio.potential ?? "—"}</td><td>{age(p, d) ?? "—"}</td><td>{morale ?? "—"}</td>
                {view !== "Full list" && <td><span className="club-cell"><Crest d={d} team={p.team} />{d.teams[p.team] ?? "—"}</span></td>}
                {view === "Injured" && <td>{p.injury?.back ? shortDay(p.injury.back) : "—"}</td>}
                <td>{line?.gp ?? "—"}</td><td>{p.position === "G" ? decimal("save_pct", line?.save_pct ?? null) : line?.points ?? "—"}</td>
              </tr>;
            })}</tbody></table>
            {!visible.length && <p>No players match. Clear the search or the position filter.</p>}
          </section>
          {pages.pager}
        </>}
      </div>
      {current && <PlayerSpotlight d={d} p={current} open={open}>
        {movable(current) && <button onClick={() => move(current)}>{assigned(current, d, plan) === id ? "Send down" : "Call up"}</button>}
      </PlayerSpotlight>}
    </div>
  </main>;
}
