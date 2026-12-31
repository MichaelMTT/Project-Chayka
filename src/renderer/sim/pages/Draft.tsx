import { useState, type CSSProperties, type ReactNode } from "react";
import { clubName, clubOf, longDate } from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { openingHoldNote } from "../franchise/draftInventory.mts";
import { draftPlayer, onClock, turns, type Turn } from "../franchise/scouting.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Grid, Panel, Top } from "../ui/Layout";
import { Badge } from "../ui/PlayerCard";
import { Empty, Pick, Tabs } from "../ui/parts";
import {
  askFirst,
  act,
  celebrate,
  openPage,
  openPlayerFromButton,
  useTab,
} from "../ui/store";
import { byClub } from "../franchise/filters.mts";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Table } from "../ui/Table";
import { Available, DraftBoard, DraftClock } from "./DraftBoard";
import { Boards } from "./DraftRoom";
import { MockDraft } from "./MockDraft";
import { ProspectList, useBoard } from "./ProspectBoard";
import { afterDraft, draftTabs } from "../ui/pages.mts";
import { Scouting } from "./Scouting";
import { ProspectCompare, type Row } from "./ProspectCompare";

const tabs = draftTabs;
const after = afterDraft;
export function Draft({ l }: { l: League }) {
  const clock = onClock(l);
  // Before the draft the page is about the class, and during it about the room.
  if (!l.draft) return <Scouting l={l} />;
  return (
    <main className="work fx-page fx-scouting">
      <Top
        title="Scouting & Draft"
        note={
          clock && l.picks.find((k) => k.id === clock.pickId)?.openingHold
            ? openingHoldNote
            : longDate(seasonDates(l.season).draft)
        }
      />
      {clock ? <Live l={l} clock={clock} /> : <Over l={l} />}
    </main>
  );
}
function Live({ l, clock }: { l: League; clock: Turn }) {
  const [tab, setTab] = useTab("Draft", tabs);
  const of = useBoard(l);
  const mine = clock.clubId === l.user;
  const draftButton = (r: Row) => (
    <button
      className="primary"
      aria-label={`Draft ${r.p.name}`}
      onClick={(e) =>
        askFirst(
          {
            text:
              "Round " +
              clock.round +
              " • Pick " +
              clock.overall +
              "\nSelect " +
              r.p.name +
              " (" +
              r.p.position +
              ")? This pick cannot be undone.",
            yes: "Draft " + r.p.name,
            run: () => {
              if (act((x) => draftPlayer(x, r.p.id))) celebrate({ kind: "pick", id: r.p.id });
            },
          },
          e.currentTarget,
        )
      }
    >
      Draft
    </button>
  );
  return (
    <>
      <DraftClock l={l} clock={clock} />
      <Tabs
        label="Draft"
        list={tabs}
        value={tab}
        onChange={setTab}
        names={{
          Boards: "Scouts' boards",
          Compare: of.compared.length ? `Compare (${of.compared.length})` : undefined,
        }}
      />
      {tab === "Board" && (
        <Grid cols="minmax(0,2.4fr) minmax(16rem,1fr)">
          <DraftBoard key={clock.round} l={l} start={clock.round} />
          <Available l={l} of={of} action={mine ? draftButton : of.listButton} />
        </Grid>
      )}
      {tab === "Prospects" && (
        <Grid cols="minmax(0,3.4fr) minmax(18rem,1fr)">
          <ProspectList l={l} of={of} draft={mine ? draftButton : undefined} />
          <Grid rows="minmax(0,1fr) minmax(0,1.5fr)">
            <Panel title="Your picks">
              <YourPicks l={l} />
            </Panel>
            <Panel title="Latest picks">
              <Latest l={l} />
            </Panel>
          </Grid>
        </Grid>
      )}
      {tab === "Boards" && <Boards l={l} of={of} draft={mine ? draftButton : undefined} />}
      {tab === "Mocks" && <MockDraft l={l} />}
      {tab === "Compare" && (
        <ProspectCompare
          l={l}
          rows={of.compared}
          actions={(r) => (
            <span className="fx-move">
              {mine && draftButton(r)}
              {of.listButton(r)}
              <button aria-label={`Remove ${r.p.name}`} onClick={() => of.compare(r.p.id)}>
                Remove
              </button>
            </span>
          )}
        />
      )}
      {tab === "Picks" && <Picks l={l} />}
    </>
  );
}
function Over({ l }: { l: League }) {
  const [tab, setTab] = useTab("Draft", after);
  const unsigned = l.draft!.made.some(
    (m) => m.clubId === l.user && l.players[m.playerId]?.status === "rights",
  );
  return (
    <>
      <YourClass l={l}>
        {unsigned && (
          <button className="primary" onClick={() => openPage("Contracts", "Unsigned picks")}>
            Sign your picks
          </button>
        )}
      </YourClass>
      <Tabs label="Draft" list={after} value={tab} onChange={setTab} />
      {tab === "Board" ? (
        <Grid cols="minmax(0,1fr)">
          <DraftBoard l={l} start={1} />
        </Grid>
      ) : tab === "Mocks" ? (
        <MockDraft l={l} />
      ) : (
        <Picks l={l} />
      )}
    </>
  );
}
/** The end of the evening: everyone the user drafted, side by side */
function YourClass({ l, children }: { l: League; children?: ReactNode }) {
  const mine = l.draft!.made.filter((m) => m.clubId === l.user && l.players[m.playerId]);
  return (
    <section
      className="fx-class"
      aria-label="Your draft class"
      style={{ "--spot": clubOf(l, l.user).field } as CSSProperties}
    >
      <div>
        <h2>The draft is over</h2>
        <p>
          {mine.length
            ? `${mine.length} ${mine.length === 1 ? "player" : "players"} for ${clubName(clubOf(l, l.user))}.`
            : "You made no picks this year."}
        </p>
        {children}
      </div>
      <ul>
        {mine.map((m) => {
          const p = l.players[m.playerId];
          return (
            <li key={m.overall}>
              <button onClick={(e) => openPlayerFromButton(p.id, e.detail)}>
                <Badge l={l} p={p} size="big" />
                <strong>{p.name}</strong>
                <small>
                  {m.overall}, {p.position}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
/** The user's turns in this draft, and who was taken with them */
function YourPicks({ l }: { l: League }) {
  const made = new Map(l.draft!.made.map((m) => [m.overall, m.playerId]));
  const mine = turns(l).filter((t) => t.clubId === l.user);
  if (!mine.length) return <Empty>You have no picks this year.</Empty>;
  return (
    <ol className="fx-list" tabIndex={0} aria-label="Your picks">
      {mine.map((t) => {
        const p = l.players[made.get(t.overall) ?? ""];
        return (
          <li key={t.overall}>
            <span>{t.overall}</span>
            {p && <Badge l={l} p={p} size="small" />}
            {p ? (
              <button className="fx-name" onClick={(e) => openPlayerFromButton(p.id, e.detail)}>
                {p.name}, {p.position}
              </button>
            ) : (
              <span className="fx-muted">Round {t.round}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
function Latest({ l }: { l: League }) {
  const made = l.draft!.made.slice(-20).reverse();
  if (!made.length) return <Empty>Nobody has been drafted yet.</Empty>;
  return (
    <ol className="fx-list" tabIndex={0} aria-label="Latest picks">
      {made.map((m) => (
        <li key={m.overall} data-mine={m.clubId === l.user || undefined}>
          <span>{m.overall}</span>
          <ClubCell l={l} id={m.clubId} />
          {l.players[m.playerId] && <Badge l={l} p={l.players[m.playerId]} size="small" />}
          <button className="fx-name" onClick={(e) => openPlayerFromButton(m.playerId, e.detail)}>
            {l.players[m.playerId]?.name}
          </button>
        </li>
      ))}
    </ol>
  );
}
/** Every turn of the draft, made or still to come */
function Picks({ l }: { l: League }) {
  const made = new Map(l.draft!.made.map((m) => [m.overall, m.playerId]));
  const all = turns(l);
  const player = (t: Turn) => l.players[made.get(t.overall) ?? ""];
  const f = useFilter<Turn>("Picks", all, {
    search: (t) => player(t)?.name ?? "",
    facets: [
      byClub(l, (t) => t.clubId),
      {
        key: "round",
        label: "Round",
        any: "All rounds",
        choices: Array.from({ length: l.config.draftRounds }, (_, i) => ({
          id: String(i + 1),
          name: `Round ${i + 1}`,
          fits: (t) => t.round === i + 1,
        })),
      },
    ],
    quick: [
      {
        key: "moved",
        name: "Traded picks",
        title: "Another club had this pick first",
        fits: (t) => t.original !== t.clubId,
      },
    ],
  });
  return (
    <div className="fx-fill">
      <FilterBar of={f} what={["pick", "picks"]} hint="Find a player" />
      <Table
        label="Picks"
        rows={f.rows}
        filter={f.mark}
        id={(t) => t.pickId}
        size={l.draft!.order.length}
        selected={(t) => t.clubId === l.user}
        empty={<NoneLeft of={f} empty="No picks this year." />}
        cols={[
          { key: "overall", label: "Pick", value: (t) => -t.overall, show: (t) => t.overall },
          { key: "round", label: "Round", value: (t) => t.round },
          {
            key: "club",
            label: "Club",
            text: true,
            value: (t) => clubName(clubOf(l, t.clubId)),
            show: (t) => <ClubCell l={l} id={t.clubId} full />,
          },
          {
            key: "from",
            label: "Original club",
            text: true,
            value: (t) => (t.original === t.clubId ? null : clubName(clubOf(l, t.original))),
          },
          {
            key: "player",
            label: "Player",
            text: true,
            value: (t) => player(t)?.name,
            show: (t) => {
              const p = player(t);
              return p ? (
                <button className="fx-name" onClick={(e) => openPlayerFromButton(p.id, e.detail)}>
                  {p.name}
                </button>
              ) : (
                "—"
              );
            },
          },
          { key: "pos", label: "Pos", text: true, value: (t) => player(t)?.position },
          { key: "nat", label: "Nation", text: true, value: (t) => player(t)?.nation },
        ]}
      />
    </div>
  );
}
