import { useMemo, type ReactNode } from "react";
import { shortDate } from "../franchise/core.mts";
import {
  AHEAD,
  DISAGREE,
  clubBoard,
  needsOf,
  scoutBoards,
  scoutsOf,
  spotNames,
  spotOf,
  type Need,
} from "../franchise/draftRoom.mts";
import type { League, Staff } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { Face, Flag } from "../ui/parts";
import { openPlayer } from "../ui/store";
import { FilterBar, nameOfRow, NoneLeft, useFilter } from "../ui/Filters";
import { Table, type Col } from "../ui/Table";
import { button, bySpot, type useBoard } from "./ProspectBoard";
import { span, type Row } from "./ProspectCompare";

const last = (s: Staff) => s.name.split(" ").slice(1).join(" ") || s.name;

const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));

/** What the club needs, position by position */
export function Needs({ list }: { list: Need[] }) {
  return (
    <ul className="fx-needs">
      {list.map((n) => (
        <li key={n.spot} data-level={n.level}>
          <div>
            <b>{spotNames[n.spot]}</b>
            <strong>{n.level}</strong>
          </div>
          <small className="fx-muted">
            {nth(n.now)} of {n.clubs} clubs today, {nth(n.place)} in {AHEAD} years.{" "}
            {n.why.join(". ")}.
          </small>
        </li>
      ))}
    </ul>
  );
}
/** Every scout's own ranking beside the one they agree on, and what the club needs */
export function Boards({
  l,
  of,
  draft,
}: {
  l: League;
  of: ReturnType<typeof useBoard>;
  /** On the clock: a button beside each name */
  draft?: (r: Row) => ReactNode;
}) {
  const scouts = scoutsOf(l);
  const boards = useMemo(() => scoutBoards(l), [l]);
  const list = useMemo(() => needsOf(l, l.user), [l]);
  const ranks = useMemo(
    () => new Map(clubBoard(l, list).map((r, i) => [r.id, { rank: i + 1, extra: r.extra }])),
    [l, list],
  );
  const priority = new Set(
    of.board.filter((r) => ranks.get(r.p.id)!.extra > 0).map((r) => spotOf(r.p)),
  );
  const at = (r: Row) => boards.get(r.p.id);
  const f = useFilter("Boards", of.board, {
    search: nameOfRow,
    facets: [bySpot],
    quick: [
      {
        key: "split",
        name: "Scouts disagree",
        title: `At least ${DISAGREE} points between the potential two of your scouts expect`,
        fits: (r) => (at(r)?.apart ?? 0) >= DISAGREE,
      },
      {
        key: "need",
        name: "Active draft priority",
        title:
          "Current or projected gaps that still break close calls. Taking a player at that position clears its priority.",
        fits: (r) => priority.has(spotOf(r.p)),
      },
    ],
  });
  const split = f.picked.split === "yes";
  const cols: Col<Row>[] = [
    {
      key: "club",
      label: "Club",
      title:
        "Team priority before applying your prospect watchlist. Needs can separate close scouting grades.",
      value: (r) => -ranks.get(r.p.id)!.rank,
      show: (r) => ranks.get(r.p.id)!.rank,
    },
    {
      key: "rank",
      label: "All",
      title: "The rank your scouts give together",
      value: (r) => -r.rank,
      show: (r) => r.rank,
    },
    {
      key: "name",
      label: "Player",
      text: true,
      value: (r) => r.p.name,
      show: (r) => (
        <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
          <Face l={l} p={r.p} size={40} />
          <Flag nation={r.p.nation} size={22} />
          {r.p.name}
        </button>
      ),
    },
    ...(draft ? [button("draft", draft)] : []),
    {
      key: "pos",
      label: "Pos",
      text: true,
      value: (r) => r.p.position,
      show: (r) =>
        priority.has(spotOf(r.p)) ? (
          <span title={`A current or future need at ${spotNames[spotOf(r.p)].toLowerCase()}`}>
            {r.p.position} <small className="fx-need">Need</small>
          </span>
        ) : (
          r.p.position
        ),
    },
    {
      key: "top",
      label: "Potential",
      title: "What your scouts say together",
      value: (r) => r.r.ceiling[0] + r.r.ceiling[1],
      show: (r) => <b>{span(r.r.ceiling)}</b>,
    },
    ...scouts.map((s): Col<Row> => {
      const mine = (r: Row) => at(r)?.by[s.id];
      return {
        key: s.id,
        label: last(s),
        title: `${s.name}'s own rank, and the potential this scout expects`,
        value: (r) => (mine(r) ? -mine(r)!.rank : null),
        show: (r) => {
          const v = mine(r),
            alone = at(r)?.alone;
          return v ? (
            <span className="fx-opinion" title={`Watched ${shortDate(v.watched)}`}>
              {v.rank}
              <small data-alone={alone?.scoutId === s.id || undefined}>{v.peak}</small>
            </span>
          ) : (
            "—"
          );
        },
      };
    }),
    {
      key: "apart",
      label: "Apart",
      title: "Points between the highest and lowest potential your scouts expect",
      value: (r) => at(r)?.apart ?? null,
    },
    button("list", of.listButton),
  ];
  return (
    <Grid cols="minmax(0,3fr) minmax(15rem,1fr)" className="fx-room">
      <div className="fx-fill">
        <FilterBar of={f} what={["prospect", "prospects"]} hint="Find a prospect" />
        <p className="fx-muted">
          {scouts.length
            ? "Club weighs needs and confidence in close calls. All shows consensus. Each scout gives rank and projected peak."
            : "Public estimates carry low confidence. Club considers needs in close calls."}
        </p>
        <Table
          wide
          key={split ? "split" : "all"}
          label="Boards"
          rows={f.rows}
          filter={f.mark}
          id={(r) => r.p.id}
          sort={{ key: split ? "apart" : "club", dir: -1 }}
          cols={cols}
          empty={<NoneLeft of={f} empty="The next draft class arrives at training camp." />}
        />
      </div>
      <Panel title="What you will need">
        <Needs list={list} />
        <p className="fx-muted">
          Your staff compare today’s roster with a {AHEAD}-year projection. Contenders lean toward
          current gaps. Rebuilders look ahead. A position loses its tie-break after one selection.
        </p>
      </Panel>
    </Grid>
  );
}
