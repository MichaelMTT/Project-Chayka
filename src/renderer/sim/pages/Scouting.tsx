import { useMemo, useState } from "react";
import { ageOf, clubName, clubOf, group, shortDate } from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { entryDeal } from "../franchise/market.mts";
import { nations } from "../franchise/names.mts";
import {
  assignScout,
  draftPlayer,
  onClock,
  prospects,
  report,
  runDraft,
  shortlist,
  type Report,
} from "../franchise/scouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { basicCols, ClubCell, nameCol } from "../ui/bits";
import { Empty, Pick, Tabs } from "../ui/parts";
import { act, openPlayer, use, useTab } from "../ui/store";
import { Table, type Col } from "../ui/Table";

const tabs = ["Prospects", "Draft", "Scouts", "Unsigned picks"] as const;
type Row = { p: Player; r: Report; rank: number };
export const span = ([a, b]: [number, number]) => (a === b ? String(a) : a + "–" + b);
export function Scouting({ l }: { l: League }) {
  const [tab, setTab] = useTab("Scouting", tabs);
  const [kind, setKind] = useState<"All" | "Shortlist" | "F" | "D" | "G">("All");
  const board = useMemo(
    () =>
      prospects(l)
        .map((p) => ({ p, r: report(l, p), rank: 0 }))
        .sort((a, b) => b.r.rank - a.r.rank)
        .map((x, i): Row => ({ ...x, rank: i + 1 })),
    [l],
  );
  const clock = onClock(l);
  const mine = clock?.clubId === l.user;
  const rows = board.filter(({ p }) =>
    kind === "All"
      ? true
      : kind === "Shortlist"
        ? l.scouting.list.includes(p.id)
        : kind === "F"
          ? "CW".includes(group(p.position))
          : group(p.position) === kind,
  );
  const cols: Col<Row>[] = [
    { key: "rank", label: "Rank", value: (r) => -r.rank, show: (r) => r.rank },
    {
      key: "name",
      label: "Player",
      text: true,
      value: (r) => r.p.name,
      show: (r) => (
        <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
          {r.p.name}
        </button>
      ),
    },
    { key: "pos", label: "Pos", text: true, value: (r) => r.p.position },
    { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
    { key: "nat", label: "Nation", text: true, value: (r) => r.p.nation },
    {
      key: "now",
      label: "Overall now",
      value: (r) => r.r.now[0] + r.r.now[1],
      show: (r) => span(r.r.now),
    },
    {
      key: "top",
      label: "Potential",
      value: (r) => r.r.ceiling[0] + r.r.ceiling[1],
      show: (r) => <b>{span(r.r.ceiling)}</b>,
    },
    { key: "known", label: "Scouted", value: (r) => r.r.known, show: (r) => r.r.known + "%" },
    {
      key: "list",
      label: "",
      value: () => null,
      show: (r) => (
        <button
          aria-pressed={l.scouting.list.includes(r.p.id)}
          onClick={() => use(shortlist(l, r.p.id))}
        >
          {l.scouting.list.includes(r.p.id) ? "On shortlist" : "Shortlist"}
        </button>
      ),
    },
    ...(mine
      ? [
          {
            key: "draft",
            label: "",
            value: () => null,
            show: (r: Row) => (
              <button
                className="primary"
                onClick={() => act((x) => draftPlayer(x, r.p.id), `${r.p.name} drafted.`)}
              >
                Draft
              </button>
            ),
          },
        ]
      : []),
  ];
  const filter = (
    <Pick
      label="Show"
      value={kind}
      list={["All", "Shortlist", "F", "D", "G"] as const}
      names={{ All: "Everyone", F: "Forwards", D: "Defenders", G: "Goalies" }}
      onChange={setKind}
    />
  );
  const table = (
    <Table
      label="Prospects"
      rows={rows}
      id={(r) => r.p.id}
      sort={{ key: "rank", dir: -1 }}
      cols={cols}
      empty={board.length ? "Nobody matches." : "The next draft class arrives at training camp."}
    />
  );
  return (
    <main className="work fx-page">
      <div className="fx-head">
        <h1>Scouting</h1>
        <span className="fx-muted">
          {l.season + 1} draft, {shortDate(seasonDates(l.season).draft)}
        </span>
      </div>
      <Tabs label="Scouting" list={tabs} value={tab} onChange={setTab} />
      {tab === "Prospects" && (
        <>
          <div className="fx-actions">
            {filter}
            <span className="fx-muted">
              Ranges narrow as your scouts watch more. You never see a prospect's exact rating.
            </span>
          </div>
          {table}
        </>
      )}
      {tab === "Draft" &&
        (!l.draft ? (
          <Order l={l} />
        ) : (
          <>
            <div className="fx-clock">
              {clock ? (
                <>
                  <strong>
                    Round {clock.round}, pick {clock.overall}
                  </strong>
                  <span>
                    {mine
                      ? "You are on the clock."
                      : `${clubName(clubOf(l, clock.clubId))} are on the clock.`}
                  </span>
                  {!mine && (
                    <button className="primary" onClick={() => act((x) => runDraft(x))}>
                      Go to my next pick
                    </button>
                  )}
                  <button
                    onClick={() =>
                      confirm("Let the assistant make your remaining picks?") &&
                      act((x) => runDraft(x, true), "The draft is over.")
                    }
                  >
                    Finish the draft
                  </button>
                </>
              ) : (
                <strong>The draft is over</strong>
              )}
            </div>
            <div className="fx-columns fx-draft">
              <section>
                <div className="fx-actions">{filter}</div>
                {table}
              </section>
              <section>
                <h2>Picks made</h2>
                <ol className="fx-list" tabIndex={0} aria-label="Picks made">
                  {[...l.draft.made].reverse().map((m) => (
                    <li key={m.overall} data-mine={m.clubId === l.user || undefined}>
                      <span>{m.overall}</span>
                      <ClubCell l={l} id={m.clubId} />
                      <button className="fx-name" onClick={() => openPlayer(m.playerId)}>
                        {l.players[m.playerId]?.name}
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </>
        ))}
      {tab === "Scouts" && (
        <Table
          label="Scouts"
          rows={l.staff.filter((s) => s.clubId === l.user && s.role === "Scout")}
          id={(s) => s.id}
          empty="You have no scouts. Hire one on the Staff page."
          cols={[
            { key: "name", label: "Scout", text: true, value: (s) => s.name },
            { key: "rating", label: "Rating", value: (s) => s.rating },
            {
              key: "where",
              label: "Assignment",
              text: true,
              value: (s) => l.scouting.assigned[s.id] ?? "Everywhere",
              show: (s) => (
                <Pick
                  hide
                  label={`Assignment for ${s.name}`}
                  value={l.scouting.assigned[s.id] ?? "Everywhere"}
                  list={["Everywhere", "Shortlist", ...nations]}
                  onChange={(w) => use(assignScout(l, s.id, w))}
                />
              ),
            },
          ]}
        />
      )}
      {tab === "Unsigned picks" && (
        <Table
          label="Unsigned picks"
          rows={Object.values(l.players)
            .filter((p) => p.clubId === l.user && p.status === "rights")
            .map((p) => ({ p }))}
          id={(r) => r.p.id}
          empty="You hold no unsigned rights."
          cols={[
            nameCol(l),
            ...basicCols<{ p: Player }>(l),
            { key: "pot", label: "Potential", value: (r) => r.p.potential },
            {
              key: "from",
              label: "Drafted",
              text: true,
              value: (r) =>
                r.p.drafted ? `${r.p.drafted.year}, ${r.p.drafted.overall} overall` : "—",
            },
            {
              key: "deal",
              label: "",
              value: () => null,
              show: (r) => (
                <button onClick={() => openPlayer(r.p.id)}>
                  {entryDeal(r.p) ? "Offer entry-level deal" : "Negotiate"}
                </button>
              ),
            },
          ]}
        />
      )}
    </main>
  );
}
function Order({ l }: { l: League }) {
  const picks = l.picks
    .filter((k) => k.owner === l.user)
    .sort((a, b) => a.year - b.year || a.round - b.round);
  return picks.length ? (
    <Table
      label="Your picks"
      rows={picks}
      id={(k) => k.id}
      cols={[
        { key: "year", label: "Draft", text: true, value: (k) => k.year },
        { key: "round", label: "Round", value: (k) => k.round },
        {
          key: "from",
          label: "Original club",
          text: true,
          value: (k) => clubName(clubOf(l, k.original)),
        },
      ]}
    />
  ) : (
    <Empty>You hold no picks.</Empty>
  );
}
