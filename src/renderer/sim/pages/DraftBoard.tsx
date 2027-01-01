import { useState, type CSSProperties, type ReactNode } from "react";
import { clubName, clubOf } from "../franchise/core.mts";
import { nameOf, nextTurn, roundBoard } from "../franchise/events.mts";
import { nextPick, runDraft, type Turn } from "../franchise/scouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { Panel } from "../ui/Layout";
import { Portrait } from "../ui/PlayerCard";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Crest, Empty, Pick } from "../ui/parts";
import { Sure } from "../ui/Sure";
import { act, openPlayer } from "../ui/store";
import { bySpot, Suggested, type useBoard } from "./ProspectBoard";
import type { Row } from "./ProspectCompare";

/** Whose turn it is, when the user picks next, and the ways to move on */
export function DraftClock({ l, clock }: { l: League; clock: Turn }) {
  const club = clubOf(l, clock.clubId),
    mine = clock.clubId === l.user,
    next = nextTurn(l),
    last = l.draft!.made.at(-1),
    taken = last && l.players[last.playerId];
  return (
    <section
      className="fx-event fx-draftclock"
      aria-label="On the clock"
      data-mine={mine || undefined}
      style={{ "--home": club.field } as CSSProperties}
    >
      <Crest club={club} size={120} />
      <div role="status">
        <p>
          Round {clock.round}, pick {clock.overall}
        </p>
        <h2>{mine ? "You are on the clock" : `${clubName(club)} on the clock`}</h2>
        <p>
          {next
            ? `Your next pick is ${next.turn.overall}${mine ? "" : `, ${next.wait === 1 ? "right after this one" : `after ${next.wait} more picks`}`}.`
            : mine
              ? "This is your last pick."
              : "You have no picks left."}
        </p>
      </div>
      {taken && (
        <button
          className="fx-announced"
          key={last.overall}
          onClick={() => openPlayer(taken.id)}
          style={{ "--spot": clubOf(l, last.clubId).field } as CSSProperties}
        >
          <Portrait l={l} p={taken} size={150} />
          <span>
            <small>
              Pick {last.overall}, {nameOf(l)(last.clubId)} select
            </small>
            <strong>{taken.name}</strong>
            <small>{taken.position}</small>
          </span>
        </button>
      )}
      <div className="fx-event-do">
        {!mine && <button onClick={() => act((x) => nextPick(x))}>Next pick</button>}
        {!mine && next && (
          <button className="primary" onClick={() => act((x) => runDraft(x))}>
            Go to my next pick
          </button>
        )}
        <Sure
          when={mine || !!next}
          ask="Let the assistant make your remaining picks? Your prospect watchlist comes first, in your order. After that your scouts decide."
          yes="Finish the draft"
          run={() => act((x) => runDraft(x, true), "The draft is over.")}
        >
          Finish the draft
        </Sure>
      </div>
    </section>
  );
}
/** A name that shrinks to an initial where the board is narrow */
function Drafted({ p }: { p: Player }) {
  const [first, ...rest] = p.name.split(" ");
  return (
    <button className="fx-name" aria-label={p.name} title={p.name} onClick={() => openPlayer(p.id)}>
      {rest.length ? (
        <>
          {first[0]}
          <span className="fx-first">{first.slice(1)}</span>
          <span className="fx-dot">.</span> {rest.join(" ")}
        </>
      ) : (
        p.name
      )}
    </button>
  );
}
/** One round at a glance: who was taken, who is on the clock and which picks are the user's */
export function DraftBoard({ l, start }: { l: League; start: number }) {
  const [round, setRound] = useState(String(start));
  const rounds = Array.from({ length: l.config.draftRounds }, (_, i) => String(i + 1));
  const list = roundBoard(l, Number(round)),
    name = nameOf(l);
  const rows = Math.ceil(list.length / (list.length > 16 ? 4 : 2));
  return (
    <Panel
      title="Draft board"
      className="fx-draftboard"
      more={
        <Pick
          label="Round"
          value={round}
          list={rounds}
          names={Object.fromEntries(rounds.map((r) => [r, "Round " + r]))}
          onChange={setRound}
        />
      }
    >
      <ol
        className="fx-round"
        aria-label={`Round ${round}`}
        tabIndex={0}
        style={{ gridTemplateRows: `repeat(${rows}, minmax(2.5rem, 1fr))` }}
      >
        {list.map((t) => (
          <li
            key={t.overall}
            data-state={t.state}
            data-mine={t.clubId === l.user || undefined}
            aria-current={t.state === "now" ? "step" : undefined}
          >
            <b>{t.overall}</b>
            <Crest club={clubOf(l, t.clubId)} size={26} />
            <div>
              {t.player ? (
                <Drafted p={t.player} />
              ) : (
                <span>{t.state === "now" ? "On the clock" : name(t.clubId)}</span>
              )}
              <small>
                {[
                  t.player && `${name(t.clubId)}, ${t.player.position}`,
                  t.state === "now" && name(t.clubId),
                  t.original !== t.clubId && `from ${name(t.original)}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </small>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
/** Who is left, as the scouts rank them or in the user's own order */
export function Available({
  l,
  of,
  action,
}: {
  l: League;
  of: ReturnType<typeof useBoard>;
  action: (r: Row) => ReactNode;
}) {
  const [by, setBy] = useState<"Scouts" | "Shortlist">("Scouts");
  const f = useFilter("Best available", by === "Scouts" ? of.board : of.own, { facets: [bySpot] });
  return (
    <Panel title="Best available">
      <FilterBar of={f} what={["left", "left"]}>
        <Pick
          label="Order"
          hide
          value={by}
          list={["Scouts", "Shortlist"] as const}
          names={{ Scouts: "Your scouts' order", Shortlist: "Prospect Watchlist" }}
          onChange={setBy}
        />
      </FilterBar>
      {by === "Shortlist" && !of.own.length ? (
        <p className="fx-empty">No players remain on your prospect watchlist.</p>
      ) : !f.rows.length && f.total ? (
        <Empty>
          <NoneLeft of={f} />
        </Empty>
      ) : (
        <Suggested l={l} rows={f.rows} action={action} />
      )}
    </Panel>
  );
}
