import { useMemo, useState, type ReactNode } from "react";
import { shortDate } from "../franchise/core.mts";
import {
  AHEAD,
  DISAGREE,
  needsOf,
  scoutBoards,
  scoutsOf,
  spotNames,
  spotOf,
  thinAt,
  type Need,
} from "../franchise/draftRoom.mts";
import type { League, Staff } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { Flag, Pick } from "../ui/parts";
import { openPlayer } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { button, type useBoard } from "./ProspectBoard";
import { span, type Row } from "./ProspectCompare";

const kinds = ["All", "Split", "Need", "C", "W", "D", "G"] as const;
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
  const [kind, setKind] = useState<(typeof kinds)[number]>("All");
  const scouts = scoutsOf(l);
  const boards = useMemo(() => scoutBoards(l), [l]);
  const list = useMemo(() => needsOf(l, l.user), [l]);
  const thin = thinAt(list);
  const at = (r: Row) => boards.get(r.p.id);
  const rows = of.board.filter((r) =>
    kind === "All"
      ? true
      : kind === "Split"
        ? (at(r)?.apart ?? 0) >= DISAGREE
        : kind === "Need"
          ? thin.has(spotOf(r.p))
          : spotOf(r.p) === kind,
  );
  const cols: Col<Row>[] = [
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
        thin.has(spotOf(r.p)) ? (
          <span title={`You are thin at ${spotNames[spotOf(r.p)].toLowerCase()}`}>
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
        <div className="fx-actions">
          <Pick
            label="Show"
            value={kind}
            list={kinds}
            names={{
              All: "Everyone",
              Split: "Scouts disagree",
              Need: "Where you are thin",
              ...spotNames,
            }}
            onChange={setKind}
          />
          <span className="fx-muted">
            {scouts.length
              ? "Under each scout: their own rank, then the potential they expect. Any of them can be wrong."
              : "You have no scouts, so there is only one ranking."}
          </span>
        </div>
        <Table
          wide
          key={kind}
          label="Boards"
          rows={rows}
          id={(r) => r.p.id}
          sort={{ key: kind === "Split" ? "apart" : "rank", dir: -1 }}
          cols={cols}
          empty={
            !of.board.length
              ? "The next draft class arrives at training camp."
              : kind === "Split"
                ? "Your scouts do not disagree about anyone they have watched."
                : kind === "Need"
                  ? "You are not thin anywhere."
                  : "No player fits."
          }
        />
      </div>
      <Panel title="What you will need">
        <Needs list={list} />
        <p className="fx-muted">
          Compares the players clubs own now with each other, {AHEAD} years on, when this class can
          help. It is an estimate by your staff.
        </p>
      </Panel>
    </Grid>
  );
}
