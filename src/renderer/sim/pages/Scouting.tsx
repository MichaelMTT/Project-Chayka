import { assignWatchRound, planWatchRound } from "../franchise/worldWatch.mts";
import { rolling } from "../franchise/draftEligibility.mts";
import { legacyClass, prospects } from "../franchise/scouting.mts";
import { lookDays, newestView } from "../franchise/scoutViews.mts";
import { WorldWatchlist } from "../ui/WorldWatch";
import { useMemo } from "react";
import { daysBetween, clubName, clubOf, shortDate } from "../franchise/core.mts";
import { staffAdvisory } from "../franchise/briefing.mts";
import { seasonDates } from "../franchise/create.mts";
import { classText, classView } from "../franchise/draftClass.mts";
import { nations } from "../franchise/names.mts";
import { assignScout, covered, rankListed, shortlist, sortListed } from "../franchise/scouting.mts";
import { specialOf } from "../franchise/specialities.mts";
import type { League } from "../franchise/types.mts";
import { unsignedPicks, type UnsignedPick } from "../franchise/unsignedPicks.mts";
import { basicCols, nameCol, potentialCol } from "../ui/bits";
import { Grid, Panel, Top } from "../ui/Layout";
import { Crest, Empty, Flag, Pick, Tabs } from "../ui/parts";
import { act, go, openPage, openPlayer, openScoutCandidates, use, useTab } from "../ui/store";
import { Table, type Col } from "../ui/Table";
import { tabsOf } from "../ui/pages.mts";
import { DraftOverview } from "./DraftOverview";
import { Boards } from "./DraftRoom";
import { MockDraft } from "./MockDraft";
import {
  aboutCols,
  button,
  mineCol,
  ProspectList,
  rankCol,
  Suggested,
  useBoard,
} from "./ProspectBoard";
import { ProspectCompare, span, type Row } from "./ProspectCompare";
import { LaterWatched, ProspectRankings } from "./ProspectRankings";

import { ScoutOpinions } from "./ScoutOpinions";

export { span };

const tabs = tabsOf.Draft;
/** How much is known on average of the prospects an assignment covers */
const progress = (l: League, where: string) => {
  const list = covered(l, where);
  return list.length
    ? Math.round(list.reduce((n, p) => n + (l.scouting.knowledge[p.id] ?? 0), 0) / list.length)
    : null;
};
export function Scouting({ l }: { l: League }) {
  const of = useBoard(l);
  const { scouts, scoutsEnding, lastDay } = staffAdvisory(l);
  const [chosenTab, setTab] = useTab("Draft", tabs);
  // From July to camp there is no class, so the pages about one would all be empty.
  const between = l.phase === "Free agency" && !of.board.length;
  const shownTabs = between
    ? tabs.filter(
        (t) =>
          t === "Watchlist" ||
          t === "Overview" ||
          t === "Rankings" ||
          t === "Scouts" ||
          (t === "Mocks" && l.scouting.mocks?.length),
      )
    : tabs;
  const tab = shownTabs.includes(chosenTab) ? chosenTab : "Overview";
  const { own, compared, compare, listButton, compareButton } = of;
  // Unsigned picks remain after the prospect pool closes in July.
  const view = useMemo(() => (of.board.length ? classView(l) : null), [l, of.board.length]);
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
        aria-label={`Take ${r.p.name} off your prospect watchlist`}
        onClick={() => use(shortlist(l, r.p.id))}
      >
        Remove
      </button>
    )),
    button("compare", compareButton),
  ];
  return (
    <main className="work fx-page fx-scouting">
      <Top
        title="Scouting & Draft"
        note={
          view &&
          `${l.season + 1} draft, ${shortDate(seasonDates(l.season).draft)}. ${classText(view)}`
        }
        tabs={
          <Tabs
            label="Draft"
            list={shownTabs}
            value={tab}
            onChange={setTab}
            names={{
              Shortlist: own.length ? `Prospect Watchlist (${own.length})` : undefined,
              Compare: compared.length ? `Compare (${compared.length})` : undefined,
            }}
          />
        }
      />
      {!scouts.length ? (
        <p className="fx-alert">
          No active scouts. New prospect visits are on hold.
          <button onClick={openScoutCandidates}>Find scouts</button>
        </p>
      ) : (
        scoutsEnding > 0 && (
          <p className="fx-alert">
            {scoutsEnding === scouts.length
              ? `Scout coverage ends unless you extend ${scouts.length === 1 ? "your last scout" : "at least one scout"} by ${shortDate(lastDay)}.`
              : `${scoutsEnding} of ${scouts.length} scouts need an extension by ${shortDate(lastDay)}.`}
            <button onClick={() => openPage("Front office", "Staff")}>Review staff</button>
          </p>
        )
      )}
      {tab === "Watchlist" && <WorldWatchlist l={l} />}
      {tab === "Overview" && <DraftOverview l={l} of={of} />}
      {tab === "Rankings" && <ProspectRankings l={l} />}
      {tab === "Prospects" && (
        <ProspectList l={l} of={of}>
          <span className="fx-muted">
            Scout estimates can miss at any coverage. Older reports become less certain.
          </span>
        </ProspectList>
      )}
      {tab === "Boards" && <Boards l={l} of={of} />}
      {tab === "Mocks" && <MockDraft l={l} />}
      {tab === "Shortlist" && !own.length && (
        <Panel
          title="Your prospect watchlist is empty. Start with your scouts’ top picks."
          className="fx-fill"
        >
          <LaterWatched l={l} />
          <Suggested tiles rows={of.board} l={l} action={listButton} />
        </Panel>
      )}
      {tab === "Shortlist" && own.length > 0 && (
        <Grid cols="minmax(0,2.4fr) minmax(18rem,1fr)">
          <div className="fx-fill">
            <div className="fx-actions">
              <button disabled={own.length < 2} onClick={() => act(sortListed)}>
                Use the scouts' order
              </button>
              <span className="fx-muted">
                Your own ranking. The assistant drafts in this order if you let it finish the draft.
                The list ends with the draft.
              </span>
            </div>
            <LaterWatched l={l} />
            <Table
              label="Prospect Watchlist"
              rows={own}
              id={(r) => r.p.id}
              sort={{ key: "mine", dir: -1 }}
              cols={ownCols}
            />
          </div>
          <Panel title="The scouts' highest, not on your list">
            <Suggested rows={of.board.filter((r) => !r.mine)} l={l} action={listButton} />
          </Panel>
        </Grid>
      )}
      {tab === "Compare" && (
        <Grid cols="minmax(0,2.6fr) minmax(18rem,1fr)">
          <ProspectCompare
            l={l}
            // Something to look at until two are chosen: the scouts' first three
            rows={compared.length > 1 ? compared : of.board.slice(0, 3)}
            note={
              compared.length > 1
                ? undefined
                : compared.length
                  ? `${compared[0].p.name} is chosen. Choose one more. Until then these are the scouts' first three.`
                  : "The scouts' first three. Choose your own from the list, up to 4."
            }
            actions={(r) => (
              <span className="fx-move">
                {listButton(r)}
                {compared.includes(r) ? (
                  <button aria-label={`Remove ${r.p.name}`} onClick={() => compare(r.p.id)}>
                    Remove
                  </button>
                ) : (
                  compareButton(r)
                )}
              </span>
            )}
          />
          <Panel title="Add a prospect">
            <Suggested
              rows={[...own, ...of.board.filter((r) => !r.mine)].filter(
                (r) => !compared.includes(r),
              )}
              l={l}
              action={compareButton}
            />
          </Panel>
        </Grid>
      )}
      {tab === "Scouts" && (
        <Grid cols="minmax(0,1.7fr) minmax(0,1fr)">
          <div className="fx-fill">
            {rolling(l) && !legacyClass(l) ? (
              <ScoutBrief l={l} />
            ) : (
              <p className="fx-muted">
                Scouts make up to four visits a day. They finish an assignment's coverage first,
                then revisit prospects with older reports. With nobody due, they help out
                everywhere. A manual assignment, including Everywhere, revokes second-opinion
                permission.
              </p>
            )}
            <Table
              label="Scouts"
              rows={scouts}
              id={(s) => s.id}
              empty="No scouts to assign."
              cols={[
                { key: "name", label: "Scout", text: true, value: (s) => s.name },
                { key: "rating", label: "Rating", value: (s) => s.rating },
                {
                  key: "special",
                  label: "Strong on",
                  title: "Their reports are more accurate on these prospects",
                  text: true,
                  value: (s) => specialOf(l, s).strong,
                },
                {
                  key: "weak",
                  label: "Weak on",
                  title: "Their reports are less accurate on these prospects",
                  text: true,
                  value: (s) => specialOf(l, s).weak,
                },
                {
                  key: "where",
                  label: "Assignment",
                  text: true,
                  value: (s) => l.scouting.assigned[s.id] ?? "Automatic",
                  show: (s) => (
                    <Pick
                      hide
                      label={`Assignment for ${s.name}`}
                      names={{ Shortlist: "Prospect Watchlist" }}
                      value={l.scouting.assigned[s.id] ?? "Automatic"}
                      list={[
                        "Automatic",
                        "Everywhere",
                        "Shortlist",
                        "Forwards",
                        "Defence",
                        "Goalies",
                        ...nations,
                      ]}
                      onChange={(w) =>
                        act((x) => assignScout(x, s.id, w === "Automatic" ? null : w))
                      }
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
          </div>
          <Panel title="Scouting coverage">
            <ScoutOpinions l={l} />
            <Coverage l={l} />
          </Panel>
        </Grid>
      )}
    </main>
  );
}
export function UnsignedPicks({ l }: { l: League }) {
  const { own, acquired, other, hasRestricted } = unsignedPicks(l);
  const groups = [
    { title: "Own picks", rows: own },
    { title: "Acquired rights", rows: acquired },
    { title: "Other rights", rows: other },
  ].filter(({ rows }) => rows.length);
  const restricted = hasRestricted && (
    <button onClick={() => go("Contracts", "Restricted")}>Restricted free agents</button>
  );
  if (!groups.length)
    return (
      <Panel title="No unsigned picks now. These are the picks you hold" className="fx-fill">
        {restricted}
        <PicksHeld l={l} years />
      </Panel>
    );

  const cols = (mine: boolean): Col<UnsignedPick>[] => [
    nameCol(l),
    ...basicCols<UnsignedPick>(l),
    potentialCol(l),
    ...(mine
      ? []
      : [
          {
            key: "origin",
            label: "Drafted by",
            text: true,
            value: (r: UnsignedPick) => (r.draftClub ? clubName(r.draftClub) : "Unavailable"),
            show: (r: UnsignedPick) =>
              r.draftClub ? (
                <span title={clubName(r.draftClub)}>{r.draftClub.nickname}</span>
              ) : (
                "Unavailable"
              ),
          },
        ]),
    {
      key: "drafted",
      label: "Drafted",
      text: true,
      value: (r) => (r.year ?? 0) * 1000 + (r.overall ?? 0),
      show: (r) =>
        r.year && r.overall ? `${r.year}, ${r.overall} overall` : (r.year ?? "Unavailable"),
    },
    {
      key: "until",
      label: "Rights until",
      title: "Sign the player before camp opens on this day, or you lose the rights",
      text: true,
      value: (r) => r.deadline,
      show: (r) => `${shortDate(r.deadline)}, ${r.deadline.slice(0, 4)}`,
    },
    {
      key: "deal",
      label: "",
      value: () => null,
      show: (r) => (
        <button onClick={() => openPlayer(r.p.id)}>
          {r.entry ? "Offer entry-level deal" : "Negotiate"}
        </button>
      ),
    },
  ];
  return (
    <Grid cols="minmax(0,3fr) minmax(17rem,1fr)">
      <Grid rows={groups.map(({ rows }) => `minmax(9rem,${rows.length + 2}fr)`).join(" ")}>
        {groups.map(({ title, rows }) => (
          <Panel key={title} title={title}>
            <Table wide label={title} rows={rows} id={(r) => r.p.id} cols={cols(rows === own)} />
          </Panel>
        ))}
      </Grid>
      <Panel title="Picks you hold">
        {restricted}
        <PicksHeld l={l} />
      </Panel>
    </Grid>
  );
}
function ScoutBrief({ l }: { l: League }) {
  const pool = prospects(l);
  const dates = pool.map((p) => newestView(l.scouting.views?.[p.id]));
  const seen = dates.filter(Boolean).length;
  const due = dates.filter((d) => d && daysBetween(d, l.date) >= lookDays).length;
  const dispatch = planWatchRound(l).length;
  return (
    <div className="fx-muted">
      <strong>
        Draft coverage · {seen} of {pool.length} seen · {due} due for another look
      </strong>
      <p>
        Automatic routes balance regions and specialities. An assignment gets first priority each
        day. The other visits cover the class, up to four per scout. Manual assignments cancel
        delegated second opinions.
      </p>
      {dispatch > 0 && (
        <button
          title="Give each available scout one watchlist player for three days, using one daily visit."
          onClick={() => act(assignWatchRound)}
        >
          Assign {dispatch} watchlist {dispatch === 1 ? "review" : "reviews"}
        </button>
      )}
    </div>
  );
}
/** What the scouts know about the prospects of every nation */
function Coverage({ l }: { l: League }) {
  const rows = ["Everywhere", ...nations]
    .map((where) => ({ where, count: covered(l, where).length, known: progress(l, where) }))
    .filter((r) => r.count);
  if (!rows.length) return <Empty>The next draft class arrives at training camp.</Empty>;
  return (
    <ul className="fx-bars fx-spread">
      {rows.map((r) => (
        <li key={r.where}>
          <span>
            {r.where !== "Everywhere" && <Flag nation={r.where} size={26} />}
            {r.where}
          </span>
          <i>
            <i style={{ width: (r.known ?? 0) + "%" }} />
          </i>
          <b>{r.known}%</b>
          <small className="fx-muted">
            {r.count} prospect{r.count > 1 && "s"}
          </small>
        </li>
      ))}
    </ul>
  );
}
/** The draft picks the user owns, soonest first */
export function PicksHeld({ l, years }: { l: League; years?: boolean }) {
  const picks = l.picks
    .filter((k) => k.owner === l.user && (!l.draft || k.year > l.season + 1))
    .sort((a, b) => a.year - b.year || a.round - b.round);
  if (!picks.length) return <Empty>You hold no picks.</Empty>;
  if (years)
    return (
      <div className="fx-grid fx-flowcols fx-years">
        {[...new Set(picks.map((k) => k.year))].map((year) => (
          <section key={year}>
            <h3>{year}</h3>
            <PickList l={l} picks={picks.filter((k) => k.year === year)} spread />
          </section>
        ))}
      </div>
    );
  return <PickList l={l} picks={picks} />;
}
function PickList({ l, picks, spread }: { l: League; picks: League["picks"]; spread?: boolean }) {
  return (
    <ul className={spread ? "fx-list fx-spread" : "fx-list"}>
      {picks.map((k) => (
        <li key={k.id}>
          <Crest club={clubOf(l, k.original)} size={34} />
          <b>{spread ? `Round ${k.round}` : `${k.year}, round ${k.round}`}</b>
          <span>
            {k.original === l.user ? "Your own" : `From ${clubName(clubOf(l, k.original))}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
