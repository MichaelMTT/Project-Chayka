import { useMemo, type ReactNode } from "react";
import { ageOf } from "../franchise/core.mts";
import { needsOf, spotNames, spotOf, thinAt, type Spot } from "../franchise/draftRoom.mts";
import { numbersOf, pointsOf, savesOf } from "../franchise/prospectNumbers.mts";
import { threes } from "../franchise/records.mts";
import {
  compareLimit,
  listed,
  prospects,
  report,
  shortlist,
  TELLS,
} from "../franchise/scouting.mts";
import { evenly } from "../franchise/scoutViews.mts";
import type { League, Player } from "../franchise/types.mts";
import { Badge } from "../ui/PlayerCard";
import { Empty, Face, Flag } from "../ui/parts";
import { leagueOf } from "../franchise/world.mts";
import { keep, openPlayer, openWorld, use, useFranchise } from "../ui/store";
import { byWord, type Facet, type Kit, type Quick } from "../franchise/filters.mts";
import { FilterBar, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { Table, type Col } from "../ui/Table";
import { ProspectCompare, span, type Row } from "./ProspectCompare";

/** Filters for prospects use what the scouts say, never what a player really is. */
export const bySpot: Facet<Row> = {
  key: "position",
  label: "Position",
  any: "All positions",
  choices: (Object.keys(spotNames) as (keyof typeof spotNames)[]).map((s) => ({
    id: s,
    name: spotNames[s],
    fits: (r) => spotOf(r.p) === s,
  })),
};
const byCeiling: Facet<Row> = {
  key: "ceiling",
  label: "Potential, as your scouts see it",
  any: "Any potential",
  choices: (
    [
      ["star", "Could be a star", 83],
      ["top", "Could lead a line or pair", 78],
      ["regular", "Could be a regular", 74],
    ] as const
  ).map(([id, name, least]) => ({ id, name, fits: (r) => r.r.ceiling[1] >= least })),
};
const byKnown: Facet<Row> = {
  key: "known",
  label: "Scouted",
  any: "Scouted or not",
  choices: [
    { id: "little", name: "Scouted under 40%", fits: (r) => r.r.known < 40 },
    { id: "some", name: "Scouted 40% or more", fits: (r) => r.r.known >= 40 },
    { id: "well", name: `Scouted ${TELLS}% or more`, fits: (r) => r.r.known >= TELLS },
  ],
};
/** Positions the club will be short of */
export const isNeeded = (thin: Set<Spot>): Quick<Row> => ({
  key: "need",
  name: "You are thin here",
  title: "Plays where your club will be short of players",
  fits: (r) => thin.has(spotOf(r.p)),
});
/** Kept in the store, so Scouting and Draft compare the same prospects. */
const chosenKey = "Compared prospects";

export const button = (key: string, show: (r: Row) => ReactNode): Col<Row> => ({
  key,
  label: "",
  value: () => null,
  show,
});
export const rankCol: Col<Row> = {
  key: "rank",
  label: "Scouts",
  title: "The rank your scouts give",
  value: (r) => -r.rank,
  show: (r) => r.rank,
};
export const mineCol: Col<Row> = {
  key: "mine",
  label: "Mine",
  title: "Your prospect watchlist ranking",
  value: (r) => r.mine && -r.mine,
  show: (r) => r.mine ?? "—",
};
/** This season in the league the prospect plays in. A list without goalies needs no save percentage. */
const numberCols = (rows: Row[]): Col<Row>[] => {
  const goalie = (r: Row) => r.p.position === "G";
  const points = (r: Row) => (r.n.now && !goalie(r) ? pointsOf(r.n.now) : null);
  const saves = (r: Row) => (r.n.now && goalie(r) ? savesOf(r.n.now) : null);
  return [
    {
      key: "league",
      label: "League",
      text: true,
      value: (r) => r.n.short,
      show: (r) =>
        r.n.short ? (
          <button
            className="fx-name"
            title={`${r.n.team}, ${r.n.league}`}
            onClick={() => openWorld(leagueOf(r.p).id)}
          >
            {r.n.short}
          </button>
        ) : (
          <span title="No confirmed affiliation">—</span>
        ),
    },
    { key: "gp", label: "GP", title: "Games this season", value: (r) => r.n.now?.gp ?? null },
    ...(rows.some((r) => !goalie(r))
      ? ([
          { key: "pts", label: "PTS", title: "Points this season", value: points },
          {
            key: "ppg",
            label: "PTS/G",
            title: "Points per game",
            value: (r) =>
              r.n.now && !goalie(r) ? Number((pointsOf(r.n.now) / r.n.now.gp).toFixed(2)) : null,
            show: (r) =>
              r.n.now && !goalie(r) ? (pointsOf(r.n.now) / r.n.now.gp).toFixed(2) : "—",
          },
        ] satisfies Col<Row>[])
      : []),
    ...(rows.some(goalie)
      ? ([
          {
            key: "sv",
            label: "SV%",
            title: "Save percentage",
            value: (r) => (saves(r) === null ? null : Number(threes(saves(r)))),
            show: (r) => threes(saves(r)),
          },
        ] satisfies Col<Row>[])
      : []),
  ];
};
/** What a list of prospects shows: what the scouts report and what they did on the ice, no ratings. */
export const aboutCols = (l: League, rows: Row[]): Col<Row>[] => [
  {
    key: "name",
    label: "Player",
    text: true,
    value: (r) => r.p.name,
    show: (r) => (
      <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
        <Face p={r.p} size={40} />
        <Flag nation={r.p.nation} size={22} />
        {r.p.name}
      </button>
    ),
  },
  { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
  { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
  { key: "nat", label: "Nation", text: true, value: (r) => r.p.nation },
  {
    key: "now",
    label: "Now",
    title: "Estimated overall now",
    value: (r) => r.r.now[0] + r.r.now[1],
    show: (r) => span(r.r.now),
  },
  {
    key: "top",
    label: "Potential",
    value: (r) => r.r.ceiling[0] + r.r.ceiling[1],
    show: (r) => <b>{span(r.r.ceiling)}</b>,
  },
  {
    key: "learns",
    label: "Learns",
    title: `How quickly scouts think potential will rise until 24. Shown from ${TELLS}% scouted.`,
    value: (r) => (r.r.learns ? { Quickly: 3, Usual: 2, Slowly: 1 }[r.r.learns] : null),
    show: (r) => r.r.learns ?? "—",
  },
  { key: "known", label: "Scouted", value: (r) => r.r.known, show: (r) => r.r.known + "%" },
  {
    key: "confidence",
    label: "Confidence",
    value: (r) => ({ Low: 1, Moderate: 2, High: 3 })[r.r.confidence],
    show: (r) => r.r.confidence,
  },
  ...numberCols(rows),
];

/** Everyone who can be drafted, and the prospects the user compares */
export function useBoard(l: League) {
  const board = useMemo(() => {
    const own = new Map(listed(l).map((id, i) => [id, i + 1]));
    return prospects(l)
      .map((p) => ({ p, r: report(l, p) }))
      .sort((a, b) => b.r.rank - a.r.rank || evenly(a.p.id, b.p.id))
      .map((x, i): Row => ({
        ...x,
        n: numbersOf(l, x.p),
        rank: i + 1,
        mine: own.get(x.p.id) ?? null,
      }));
  }, [l]);
  const own = board.filter((r) => r.mine).sort((a, b) => a.mine! - b.mine!);
  const chosen = useFranchise((s) => s.tab[chosenKey]) ?? "";
  // Someone who was drafted meanwhile drops out.
  const compared = chosen.split(" ").flatMap((id) => board.find((r) => r.p.id === id) ?? []);
  const compare = (id: string) => {
    const ids = compared.map((r) => r.p.id);
    keep(
      chosenKey,
      (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, compareLimit)).join(
        " ",
      ),
    );
  };
  const listButton = (r: Row) => (
    <button
      aria-label={
        r.mine
          ? `Remove ${r.p.name} from prospect watchlist`
          : `Watch ${r.p.name} on your prospect watchlist`
      }
      aria-pressed={!!r.mine}
      onClick={() => use(shortlist(l, r.p.id))}
    >
      {r.mine ? "Watching" : "Watch"}
    </button>
  );
  const compareButton = (r: Row) => {
    const on = compared.includes(r),
      full = !on && compared.length >= compareLimit;
    return (
      <button
        aria-pressed={on}
        disabled={full}
        title={full ? `You can compare up to ${compareLimit} prospects.` : undefined}
        onClick={() => compare(r.p.id)}
      >
        {on ? "Comparing" : "Compare"}
      </button>
    );
  };
  return { board, own, compared, compare, listButton, compareButton };
}
type Board = ReturnType<typeof useBoard>;

/** A prospect beside the ones the scouts rank just above and below */
export function Peers({ l, p }: { l: League; p: Player }) {
  const { board, listButton, compareButton } = useBoard(l);
  const at = board.findIndex((r) => r.p.id === p.id);
  const from = Math.max(0, Math.min(at - 1, board.length - 3));
  const near = board.slice(from, from + 3);
  return (
    <ProspectCompare
      l={l}
      rows={near}
      actions={(r) => (
        <span className="fx-move">
          {listButton(r)}
          {compareButton(r)}
        </span>
      )}
    />
  );
}
/** The highest prospects of a list, each with a photo and one button */
export function Suggested({
  l,
  rows,
  action,
  tiles,
}: {
  l: League;
  rows: Row[];
  /** In columns, where the list has the page to itself */
  tiles?: boolean;
  action: (r: Row) => ReactNode;
}) {
  if (!rows.length) return <Empty>The next draft class arrives at training camp.</Empty>;
  return (
    <ul className={`fx-list fx-block fx-suggestions${tiles ? " fx-tilelist" : ""}`}>
      {rows.slice(0, tiles ? 60 : 30).map((r) => (
        <li key={r.p.id}>
          <Badge l={l} p={r.p} />
          <div>
            <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
              {r.p.name}
            </button>
            <small className="fx-muted">
              {r.rank}. {r.p.position}, {r.n.short && `${r.n.short}, `}potential {span(r.r.ceiling)}
              , {r.r.confidence.toLowerCase()} confidence
            </small>
          </div>
          {action(r)}
        </li>
      ))}
    </ul>
  );
}
/** The prospects with a filter. `draft` adds a button beside each name. */
export function ProspectList({
  l,
  of: { board, listButton, compareButton },
  draft,
  children,
}: {
  l: League;
  of: Board;
  draft?: (r: Row) => ReactNode;
  children?: ReactNode;
}) {
  const thin = useMemo(() => thinAt(needsOf(l, l.user)), [l]);
  const kit: Kit<Row> = {
    search: nameOfRow,
    facets: [
      bySpot,
      byWord("nation", "Nation", "All nations", board, (r) => r.p.nation),
      byCeiling,
      byKnown,
    ],
    quick: [
      {
        key: "mine",
        name: "Prospect Watchlist",
        title: "Show only your watchlist, in your order",
        fits: (r) => !!r.mine,
      },
      isNeeded(thin),
    ],
  };
  const f = useFilter("Prospects", board, kit),
    rows = f.rows,
    own = f.picked.mine === "yes";
  const about = aboutCols(l, rows);
  // Beside the name, where a narrow window cannot hide it.
  if (draft) about.splice(1, 0, button("draft", draft));
  return (
    <div className="fx-fill">
      <FilterBar of={f} what={["prospect", "prospects"]} hint="Find a prospect" end={children} />
      <Table
        wide
        // The shortlist opens in the user's own order.
        key={own ? "own" : "scouts"}
        label="Prospects"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: own ? "mine" : "rank", dir: -1 }}
        cols={[
          rankCol,
          mineCol,
          ...about,
          button("list", listButton),
          button("compare", compareButton),
        ]}
        filter={f.mark}
        empty={<NoneLeft of={f} empty="The next draft class arrives at training camp." />}
      />
    </div>
  );
}
