import { useMemo } from "react";
import { shortDate } from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { classText, classView } from "../franchise/draftClass.mts";
import { entryDeal } from "../franchise/market.mts";
import { nations } from "../franchise/names.mts";
import { assignScout, covered, rankListed, shortlist, sortListed } from "../franchise/scouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { basicCols, nameCol } from "../ui/bits";
import { Pick, Tabs } from "../ui/parts";
import { act, openPlayer, use, useTab } from "../ui/store";
import { Table } from "../ui/Table";
import { aboutCols, button, mineCol, ProspectList, rankCol, useBoard } from "./ProspectBoard";
import { ProspectCompare, span, type Row } from "./ProspectCompare";

export { span };

const tabs = ["Prospects", "Shortlist", "Compare", "Scouts", "Unsigned picks"] as const;
/** How much is known on average of the prospects an assignment covers */
const progress = (l: League, where: string) => {
  const list = covered(l, where);
  return list.length
    ? Math.round(list.reduce((n, p) => n + (l.scouting.knowledge[p.id] ?? 0), 0) / list.length)
    : null;
};
export function Scouting({ l }: { l: League }) {
  const [tab, setTab] = useTab("Scouting", tabs);
  const of = useBoard(l);
  const { own, compared, compare, listButton, compareButton } = of;
  const view = useMemo(() => classView(l), [l]);
  const place = (r: Row, to: number) => act((x) => rankListed(x, r.p.id, to));
  const ownCols = [
    mineCol,
    button("move", (r) => (
      <span className="fx-move">
        <button
          aria-label={`Move ${r.p.name} up`}
          disabled={r.mine === 1}
          onClick={() => place(r, r.mine! - 2)}
        >
          ↑
        </button>
        <button
          aria-label={`Move ${r.p.name} down`}
          disabled={r.mine === own.length}
          onClick={() => place(r, r.mine!)}
        >
          ↓
        </button>
        <button
          aria-label={`Move ${r.p.name} to the top`}
          disabled={r.mine === 1}
          onClick={() => place(r, 0)}
        >
          Top
        </button>
      </span>
    )),
    ...aboutCols(l, own).filter((c) => c.key !== "nat"),
    rankCol,
    button("off", (r) => (
      <button
        aria-label={`Take ${r.p.name} off the shortlist`}
        onClick={() => use(shortlist(l, r.p.id))}
      >
        Remove
      </button>
    )),
    button("compare", compareButton),
  ];
  return (
    <main className="work fx-page">
      <div className="fx-head">
        <h1>Scouting</h1>
        <span className="fx-muted">
          {l.season + 1} draft, {shortDate(seasonDates(l.season).draft)}
          {view && ". " + classText(view)}
        </span>
      </div>
      <Tabs
        label="Scouting"
        list={tabs}
        value={tab}
        onChange={setTab}
        names={{
          Shortlist: own.length ? `Shortlist (${own.length})` : undefined,
          Compare: compared.length ? `Compare (${compared.length})` : undefined,
        }}
      />
      {tab === "Prospects" && (
        <ProspectList l={l} of={of}>
          <span className="fx-muted">
            Ranges narrow as your scouts watch more. You never see a prospect's exact rating. Points
            also depend on ice time and linemates.
          </span>
        </ProspectList>
      )}
      {tab === "Shortlist" && (
        <>
          <div className="fx-actions">
            <button disabled={own.length < 2} onClick={() => act(sortListed)}>
              Use the scouts' order
            </button>
            <span className="fx-muted">
              Your own ranking. The assistant drafts in this order if you let it finish the draft.
              The list ends with the draft.
            </span>
          </div>
          <Table
            label="Shortlist"
            rows={own}
            id={(r) => r.p.id}
            sort={{ key: "mine", dir: -1 }}
            cols={ownCols}
            empty="Nobody is on your shortlist. Add prospects from the Prospects tab."
          />
        </>
      )}
      {tab === "Compare" && (
        <ProspectCompare
          l={l}
          rows={compared}
          actions={(r) => (
            <span className="fx-move">
              {listButton(r)}
              <button aria-label={`Remove ${r.p.name}`} onClick={() => compare(r.p.id)}>
                Remove
              </button>
            </span>
          )}
        />
      )}
      {tab === "Scouts" && (
        <>
          <p className="fx-muted">
            Four prospects a day for each scout. The fewer an assignment covers, the sooner ranges
            narrow. When everyone there is known, the scout helps out everywhere.
          </p>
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
              {
                key: "size",
                label: "Prospects",
                title: "How many prospects the assignment covers",
                value: (s) => covered(l, l.scouting.assigned[s.id] ?? "Everywhere").length,
              },
              {
                key: "known",
                label: "Scouted",
                title: "Average over the prospects the assignment covers",
                value: (s) => progress(l, l.scouting.assigned[s.id] ?? "Everywhere"),
                show: (s) => {
                  const v = progress(l, l.scouting.assigned[s.id] ?? "Everywhere");
                  return v === null ? "—" : v + "%";
                },
              },
            ]}
          />
        </>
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
