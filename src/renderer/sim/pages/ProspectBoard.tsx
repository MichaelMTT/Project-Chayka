import { useMemo, useState, type ReactNode } from "react";
import { ageOf, group } from "../franchise/core.mts";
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
import { Empty, Face, Flag, Pick } from "../ui/parts";
import { keep, openPlayer, use, useFranchise } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { ProspectCompare, span, type Row } from "./ProspectCompare";

const kinds = ["All", "Shortlist", "F", "D", "G"] as const;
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
  title: "The rank on your shortlist",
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
      show: (r) => <span title={`${r.n.team}, ${r.n.league}`}>{r.n.short}</span>,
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
    <button aria-pressed={!!r.mine} onClick={() => use(shortlist(l, r.p.id))}>
      {r.mine ? "On shortlist" : "Shortlist"}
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
              {r.rank}. {r.p.position}, {r.n.short}, potential {span(r.r.ceiling)},{" "}
              {r.r.confidence.toLowerCase()} confidence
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
  const [kind, setKind] = useState<(typeof kinds)[number]>("All");
  const rows = useMemo(
    () =>
      board.filter(({ p, mine }) =>
        kind === "All"
          ? true
          : kind === "Shortlist"
            ? !!mine
            : kind === "F"
              ? "CW".includes(group(p.position))
              : group(p.position) === kind,
      ),
    [board, kind],
  );
  const about = aboutCols(l, rows);
  // Beside the name, where a narrow window cannot hide it.
  if (draft) about.splice(1, 0, button("draft", draft));
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick
          label="Show"
          value={kind}
          list={kinds}
          names={{ All: "Everyone", F: "Forwards", D: "Defensemen", G: "Goalies" }}
          onChange={setKind}
        />
        {children}
      </div>
      <Table
        wide
        // The shortlist opens in the user's own order.
        key={kind === "Shortlist" ? "own" : "scouts"}
        label="Prospects"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: kind === "Shortlist" ? "mine" : "rank", dir: -1 }}
        cols={[
          rankCol,
          mineCol,
          ...about,
          button("list", listButton),
          button("compare", compareButton),
        ]}
        empty={board.length ? "No player fits." : "The next draft class arrives at training camp."}
      />
    </div>
  );
}
