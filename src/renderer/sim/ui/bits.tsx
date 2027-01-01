import { rightsKnowledge, unsignedRights } from "../franchise/viewerKnowledge.mts";
import { letterOf } from "../franchise/leaders.mts";
import { listedPositions } from "../franchise/positions.mts";
import { backText } from "../franchise/medical.mts";
import type { League, Player, SeasonLine } from "../franchise/types.mts";
import {
  ageOf,
  clubName,
  clubOf,
  healthy,
  hit,
  money,
  overall,
  shortDate,
} from "../franchise/core.mts";
import {
  clock,
  gaa,
  num,
  percent,
  points,
  recordText,
  savePct,
  threes,
} from "../franchise/records.mts";
import { projections } from "../franchise/projections.mts";
import { Crest, Face, Flag, Rating } from "./parts";
import { openClub, openPlayerFromButton, openTeam } from "./store";
import type { Col } from "./Table";

export const Name = ({ l, p }: { l: League; p: Player }) => (
  <button className="fx-name" onClick={(e) => openPlayerFromButton(p.id, e.detail)}>
    <Face p={p} size={40} />
    <Flag nation={p.nation} size={18} />
    {p.name}
    {letterOf(l, p) && (
      <em title={letterOf(l, p) === "C" ? "Captain" : "Alternate captain"}>{letterOf(l, p)}</em>
    )}
    {!healthy(l, p) && <em title={`${p.injury!.description}, back ${backText(l, p)}`}>Injured</em>}
    {p.request && <em title={p.request.reason}>Wants a trade</em>}
    {p.suspension && <em title={p.suspension.reason}>Suspended, {p.suspension.games} left</em>}
  </button>
);
/** A name in a sentence. Someone the career no longer knows cannot be opened. */
export const Person = ({ l, id, name }: { l: League; id: string; name?: string }) =>
  l.players[id] ? (
    <button className="fx-name" onClick={(e) => openPlayerFromButton(id, e.detail)}>
      {l.players[id].name}
    </button>
  ) : (
    <>{name ?? "Retired player"}</>
  );
/** A junior or college club */
export const Team = ({ name, league }: { name: string; league?: string }) => (
  <button className="fx-name" onClick={() => openTeam(name, league)}>
    {name}
  </button>
);
export const ClubCell = ({ l, id, full }: { l: League; id: string | null; full?: boolean }) =>
  id ? (
    <span className="fx-club">
      <Crest club={clubOf(l, id)} size={24} />
      {full ? clubName(clubOf(l, id)) : clubOf(l, id).short}
    </span>
  ) : (
    <span className="fx-muted">Free agent</span>
  );
export function TeamLink({ l, id, full }: { l: League; id: string | null; full?: boolean }) {
  const cell = <ClubCell l={l} id={id} full={full} />;
  return id ? (
    <button
      className="fx-name"
      aria-label={"Open " + clubName(clubOf(l, id))}
      onClick={() => openClub(id)}
    >
      {cell}
    </button>
  ) : (
    cell
  );
}
export const span = ([a, b]: [number, number]) => (a === b ? String(a) : a + "–" + b);
type P = { p: Player };
export const potentialCol = <T extends P>(l: League): Col<T> => {
  const project = projections(l);
  return {
    key: "pot",
    label: "Potential",
    title: "Where your staff expect the player to peak. They can be wrong.",
    value: (r) => {
      if (unsignedRights(r.p)) return null;
      const [low, high] = project(r.p).range;
      return low + high;
    },
    show: (r) => rightsKnowledge(l, r.p)?.peak ?? span(project(r.p).range),
  };
};
export const nameCol = <T extends P>(l: League): Col<T> => ({
  key: "name",
  label: "Player",
  text: true,
  value: (r) => r.p.name,
  show: (r) => <Name l={l} p={r.p} />,
});
export const clubCol = <T extends P>(l: League): Col<T> => ({
  key: "club",
  label: "Team",
  text: true,
  value: (r) => (r.p.clubId ? clubOf(l, r.p.clubId).short : ""),
  show: (r) => <TeamLink l={l} id={r.p.clubId} />,
});
export const basicCols = <T extends P>(l: League): Col<T>[] => [
  { key: "pos", label: "Pos", text: true, value: (r) => listedPositions(r.p) },
  { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
  {
    key: "ovr",
    label: "OVR",
    value: (r) => (unsignedRights(r.p) ? null : overall(r.p)),
    show: (r) => rightsKnowledge(l, r.p)?.label ?? <Rating v={overall(r.p)} />,
  },
];
export const dealCols = <T extends P>(): Col<T>[] => [
  {
    key: "salary",
    label: "Salary",
    value: (r) => (r.p.contract ? hit(r.p) : undefined),
    show: (r) => (r.p.contract ? money(hit(r.p)) : "—"),
  },
  { key: "years", label: "Years", value: (r) => r.p.contract?.years },
];
type S = { s: SeasonLine | undefined };
const n = (v: number | null | undefined, d = 0) => num(v, d);
export const skaterCols = <T extends S>(): Col<T>[] => [
  { key: "gp", label: "GP", value: (r) => r.s?.gp },
  { key: "g", label: "G", value: (r) => r.s?.g },
  { key: "a", label: "A", value: (r) => r.s?.a },
  {
    key: "pts",
    label: "PTS",
    value: (r) => r.s && points(r.s),
    show: (r) => <b>{r.s ? points(r.s) : "—"}</b>,
  },
  { key: "pm", label: "+/-", value: (r) => r.s?.plusMinus },
  { key: "sog", label: "S", title: "Shots on goal", value: (r) => r.s?.sog },
  {
    key: "sp",
    label: "S%",
    value: (r) => (r.s?.sog ? r.s.g / r.s.sog : null),
    show: (r) => percent(r.s?.sog ? r.s.g / r.s.sog : null),
  },
  {
    key: "xg",
    label: "xG",
    title: "Expected goals",
    value: (r) => r.s?.xg,
    show: (r) => n(r.s?.xg, 1),
  },
  { key: "hits", label: "HIT", value: (r) => r.s?.hits },
  { key: "blocks", label: "BLK", value: (r) => r.s?.blocks },
  { key: "pim", label: "PIM", value: (r) => r.s?.pim },
  {
    key: "drawn",
    label: "PD",
    title: "Penalty minutes drawn. Counted since game engine 0.6.0",
    value: (r) => r.s?.drawn,
  },
  {
    key: "toi",
    label: "TOI/G",
    value: (r) => (r.s?.gp ? r.s.toi / r.s.gp : null),
    show: (r) => (r.s?.gp ? clock(r.s.toi / r.s.gp) : "—"),
  },
];
export const advancedCols = <T extends S>(): Col<T>[] => {
  const per = (r: T, v: number | null | undefined) =>
    r.s?.toi && v != null ? (v * 3600) / r.s.toi : null;
  const rate = (
    key: string,
    label: string,
    title: string,
    v: (s: SeasonLine) => number | null,
  ): Col<T> => ({
    key,
    label,
    title,
    value: (r) => per(r, r.s && v(r.s)),
    show: (r) => n(per(r, r.s && v(r.s)), 2),
  });
  const part = (
    key: string,
    label: string,
    title: string,
    a: (s: SeasonLine) => number | null,
    b: (s: SeasonLine) => number | null,
  ): Col<T> => {
    const v = (r: T) => {
      const x = r.s && a(r.s),
        y = r.s && b(r.s);
      return x != null && y != null && x + y ? x / (x + y) : null;
    };
    return { key, label, title, value: v, show: (r) => percent(v(r)) };
  };
  return [
    { key: "gp", label: "GP", value: (r) => r.s?.gp },
    rate("g60", "G/60", "Goals per 60 minutes", (s) => s.g),
    rate("p60", "P/60", "Points per 60 minutes", points),
    rate("s60", "S/60", "Shots per 60 minutes", (s) => s.sog),
    rate("x60", "xG/60", "Expected goals per 60 minutes", (s) => s.xg),
    {
      key: "gax",
      label: "G-xG",
      title: "Goals above expected",
      value: (r) => (r.s && r.s.xg !== null ? r.s.g - r.s.xg : null),
      show: (r) => n(r.s && r.s.xg !== null ? r.s.g - r.s.xg : null, 1),
    },
    part(
      "cf",
      "CF%",
      "Share of shot attempts on the ice, even strength",
      (s) => s.onFor,
      (s) => s.onAgainst,
    ),
    part(
      "xgf",
      "xGF%",
      "Share of expected goals on the ice, even strength",
      (s) => s.onXgFor,
      (s) => s.onXgAgainst,
    ),
    part(
      "fo",
      "FO%",
      "Faceoffs won",
      (s) => s.fow,
      (s) => s.fol,
    ),
    part(
      "pass",
      "Pass%",
      "Passes completed",
      (s) => s.passesCompleted,
      (s) => s.passes - s.passesCompleted,
    ),
    { key: "ta", label: "TKA", value: (r) => r.s?.takeaways },
    { key: "gv", label: "GVA", value: (r) => r.s?.giveaways },
    {
      key: "pp",
      label: "PP/G",
      title: "Power-play time per game",
      value: (r) => (r.s?.gp ? r.s.ppToi / r.s.gp : null),
      show: (r) => (r.s?.gp ? clock(r.s.ppToi / r.s.gp) : "—"),
    },
    {
      key: "pk",
      label: "PK/G",
      title: "Penalty-kill time per game",
      value: (r) => (r.s?.gp ? r.s.pkToi / r.s.gp : null),
      show: (r) => (r.s?.gp ? clock(r.s.pkToi / r.s.gp) : "—"),
    },
  ];
};
export const goalieCols = <T extends S>(): Col<T>[] => [
  { key: "gp", label: "GP", value: (r) => r.s?.gp },
  { key: "rec", label: "Record", value: (r) => r.s?.w, show: (r) => (r.s ? recordText(r.s) : "—") },
  { key: "sa", label: "SA", value: (r) => r.s?.sa },
  { key: "ga", label: "GA", value: (r) => r.s?.ga },
  {
    key: "sv",
    label: "SV%",
    value: (r) => r.s && savePct(r.s),
    show: (r) => <b>{threes(r.s ? savePct(r.s) : null)}</b>,
  },
  {
    key: "gaa",
    label: "GAA",
    value: (r) => r.s && -(gaa(r.s) ?? 99),
    show: (r) => n(r.s ? gaa(r.s) : null, 2),
  },
  {
    key: "xga",
    label: "xGA",
    title: "Expected goals against",
    value: (r) => r.s?.xga,
    show: (r) => n(r.s?.xga, 1),
  },
  {
    key: "gsax",
    label: "GSAx",
    title: "Goals saved above expected",
    value: (r) => (r.s && r.s.xga !== null ? r.s.xga - r.s.ga : null),
    show: (r) => n(r.s && r.s.xga !== null ? r.s.xga - r.s.ga : null, 1),
  },
  {
    key: "hd",
    label: "HDSV%",
    title: "High-danger save percentage",
    value: (r) => r.s && savePct({ sa: r.s.hdsa, ga: r.s.hdga }),
    show: (r) => threes(r.s ? savePct({ sa: r.s.hdsa, ga: r.s.hdga }) : null),
  },
  { key: "so", label: "SO", value: (r) => r.s?.so },
];
/** Opens the page with the offer. While the agent will not talk, it says until when. */
export function TalkButton({ l, p }: { l: League; p: Player }) {
  const until = l.talks[p.id]?.until ?? "";
  return (
    <button onClick={(e) => openPlayerFromButton(p.id, e.detail)}>
      {until > l.date ? `No talks until ${shortDate(until)}` : "Negotiate"}
    </button>
  );
}
