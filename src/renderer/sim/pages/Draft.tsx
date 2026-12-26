import { useState } from "react";
import { clubName, clubOf, longDate } from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { draftPlayer, onClock, runDraft, turns, type Turn } from "../franchise/scouting.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Empty, Pick, Tabs } from "../ui/parts";
import { act, openPage, openPlayer, useTab } from "../ui/store";
import { Table } from "../ui/Table";
import { ProspectList, useBoard } from "./ProspectBoard";
import { ProspectCompare, span, type Row } from "./ProspectCompare";

const tabs = ["Prospects", "Compare", "Picks"] as const;
export function Draft({ l }: { l: League }) {
  const clock = onClock(l);
  return (
    <main className="work fx-page">
      <div className="fx-head">
        <h1>Draft</h1>
        <span className="fx-muted">{longDate(seasonDates(l.season).draft)}</span>
      </div>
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
        <button
          onClick={() =>
            (!(mine || next) ||
              confirm(
                "Let the assistant make your remaining picks? Your shortlist comes first, in your order. After that your scouts decide.",
              )) &&
            act((x) => runDraft(x, true), "The draft is over.")
          }
        >
          Finish the draft
        </button>
      </div>
      <Tabs
        label="Draft"
        list={tabs}
        value={tab}
        onChange={setTab}
        names={of.compared.length ? { Compare: `Compare (${of.compared.length})` } : undefined}
      />
      {tab === "Prospects" && (
        <div className="fx-columns fx-draft">
          <section>
            <ProspectList l={l} of={of} draft={mine ? draftButton : undefined} />
          </section>
          <section>
            <h2>Your picks</h2>
            <YourPicks l={l} />
            <h2>Latest picks</h2>
            <Latest l={l} />
          </section>
        </div>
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
    <>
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
            show: (t) => <ClubCell l={l} id={t.clubId} />,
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
    </>
  );
}
function Before({ l }: { l: League }) {
  const { own } = useBoard(l);
  const picks = l.picks
    .filter((k) => k.owner === l.user)
    .sort((a, b) => a.year - b.year || a.round - b.round);
  return (
    <div className="fx-columns fx-draft">
      <section>
        <h2>Your picks</h2>
        <Table
          label="Your picks"
          rows={picks}
          id={(k) => k.id}
          empty="You hold no picks."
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
      </section>
      <section>
        <h2>
          Your shortlist <button onClick={() => openPage("Scouting", "Shortlist")}>Scouting</button>
        </h2>
        {own.length ? (
          <ol className="fx-list" tabIndex={0} aria-label="Your shortlist">
            {own.map((r) => (
              <li key={r.p.id}>
                <span>{r.mine}</span>
                <button className="fx-name" onClick={() => openPlayer(r.p.id)}>
                  {r.p.name}, {r.p.position}
                </button>
                <span title="Potential, as your scouts see it">{span(r.r.ceiling)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>Nobody is on your shortlist. Add prospects on the Scouting page.</Empty>
        )}
      </section>
    </div>
  );
}
