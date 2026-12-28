import { useState } from "react";
import { clubName, clubOf, longDate } from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { draftPlayer, onClock, runDraft, turns, type Turn } from "../franchise/scouting.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Sure } from "../ui/Sure";
import { Grid, Panel, Top } from "../ui/Layout";
import { Badge } from "../ui/PlayerCard";
import { Empty, Pick, Tabs } from "../ui/parts";
import { act, openPage, openPlayer, useTab } from "../ui/store";
import { Table } from "../ui/Table";
import { ProspectList, Suggested, useBoard } from "./ProspectBoard";
import { PicksHeld } from "./Scouting";
import { ProspectCompare, span, type Row } from "./ProspectCompare";

const tabs = ["Prospects", "Compare", "Picks"] as const;
export function Draft({ l }: { l: League }) {
  const clock = onClock(l);
  return (
    <main className="work fx-page">
      <Top title="Draft" note={longDate(seasonDates(l.season).draft)} />
      {!l.draft ? <Before l={l} /> : clock ? <Live l={l} clock={clock} /> : <Over l={l} />}
    </main>
  );
}
function Live({ l, clock }: { l: League; clock: Turn }) {
  const [tab, setTab] = useTab("Draft", tabs);
  const of = useBoard(l);
  const mine = clock.clubId === l.user;
  const next = turns(l).find((t) => t.overall > clock.overall && t.clubId === l.user);
  const draftButton = (r: Row) => (
    <button
      className="primary"
      aria-label={`Draft ${r.p.name}`}
      onClick={() => act((x) => draftPlayer(x, r.p.id), `${r.p.name} drafted.`)}
    >
      Draft
    </button>
  );
  return (
    <>
      <div className="fx-clock" role="status">
        <strong>
          Round {clock.round}, pick {clock.overall}
        </strong>
        <span>
          {mine
            ? "You are on the clock."
            : `${clubName(clubOf(l, clock.clubId))} are on the clock.`}{" "}
          {next ? `Your next pick is ${next.overall}.` : !mine && "You have no picks left."}
        </span>
        {!mine && next && (
          <button className="primary" onClick={() => act((x) => runDraft(x))}>
            Go to my next pick
          </button>
        )}
        <Sure
          when={mine || !!next}
          ask="Let the assistant make your remaining picks? Your shortlist comes first, in your order. After that your scouts decide."
          yes="Finish the draft"
          run={() => act((x) => runDraft(x, true), "The draft is over.")}
        >
          Finish the draft
        </Sure>
      </div>
      <Tabs
        label="Draft"
        list={tabs}
        value={tab}
        onChange={setTab}
        names={of.compared.length ? { Compare: `Compare (${of.compared.length})` } : undefined}
      />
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
  const unsigned = l.draft!.made.some(
    (m) => m.clubId === l.user && l.players[m.playerId]?.status === "rights",
  );
  return (
    <>
      <div className="fx-clock">
        <strong>The draft is over</strong>
        <span />
        {unsigned && (
          <button className="primary" onClick={() => openPage("Scouting", "Unsigned picks")}>
            Sign your picks
          </button>
        )}
      </div>
      <Picks l={l} />
    </>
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
              <button className="fx-name" onClick={() => openPlayer(p.id)}>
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
          <button className="fx-name" onClick={() => openPlayer(m.playerId)}>
            {l.players[m.playerId]?.name}
          </button>
        </li>
      ))}
    </ol>
  );
}
/** Every turn of the draft, made or still to come */
function Picks({ l }: { l: League }) {
  const [show, setShow] = useState<"All" | "Mine">("All");
  const made = new Map(l.draft!.made.map((m) => [m.overall, m.playerId]));
  const rows = turns(l).filter((t) => show === "All" || t.clubId === l.user);
  const player = (t: Turn) => l.players[made.get(t.overall) ?? ""];
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <Pick
          label="Show"
          value={show}
          list={["All", "Mine"] as const}
          names={{ All: "All clubs", Mine: "Your club" }}
          onChange={setShow}
        />
      </div>
      <Table
        label="Picks"
        rows={rows}
        id={(t) => t.pickId}
        size={l.draft!.order.length}
        selected={(t) => t.clubId === l.user}
        empty="You have no picks this year."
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
                <button className="fx-name" onClick={() => openPlayer(p.id)}>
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
function Before({ l }: { l: League }) {
  const { own, board, listButton } = useBoard(l);
  // Between the draft and training camp there is no class yet, so the last one is shown.
  if (!board.length) {
    const last = Math.max(0, ...Object.values(l.players).map((p) => p.drafted?.year ?? 0));
    const made = Object.values(l.players)
      .filter((p) => last && p.drafted?.year === last)
      .sort((a, b) => a.drafted!.overall - b.drafted!.overall);
    return (
      <Grid cols="minmax(0,1fr) minmax(0,2.6fr)">
        <Panel title="Your picks">
          <PicksHeld l={l} />
        </Panel>
        <Panel title={made.length ? `The ${last} draft` : "The next draft"}>
          <p className="fx-muted">The next class arrives at training camp.</p>
          <ul className="fx-list fx-tilelist">
            {made.map((p) => (
              <li key={p.id}>
                <span>{p.drafted!.overall}</span>
                <Badge l={l} p={p} />
                <button className="fx-name" onClick={() => openPlayer(p.id)}>
                  {p.name}, {p.position}
                </button>
                <ClubCell l={l} id={p.drafted!.clubId} />
              </li>
            ))}
          </ul>
        </Panel>
      </Grid>
    );
  }
  return (
    <Grid
      cols={
        own.length
          ? "minmax(0,1fr) minmax(0,1.15fr) minmax(0,1.15fr)"
          : "minmax(0,1fr) minmax(0,2.6fr)"
      }
    >
      <Panel title="Your picks">
        <PicksHeld l={l} />
      </Panel>
      {own.length > 0 && (
        <Panel
          title="Your shortlist"
          more={<button onClick={() => openPage("Scouting", "Shortlist")}>Scouting</button>}
        >
          <ol className="fx-list" tabIndex={0} aria-label="Your shortlist">
            {own.map((r) => (
              <li key={r.p.id}>
                <span>{r.mine}</span>
                <Badge l={l} p={r.p} />
                <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
                  {r.p.name}, {r.p.position}
                </button>
                <span title={`Potential estimate, ${r.r.confidence.toLowerCase()} confidence`}>
                  {span(r.r.ceiling)}
                </span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
      <Panel
        title="The scouts' ranking"
        more={<button onClick={() => openPage("Scouting", "Prospects")}>All prospects</button>}
      >
        <Suggested l={l} rows={board} action={listButton} tiles={!own.length} />
      </Panel>
    </Grid>
  );
}
