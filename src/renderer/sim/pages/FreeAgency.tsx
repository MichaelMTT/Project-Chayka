import { viewerKnowledge, byVisibleOverall } from "../franchise/viewerKnowledge.mts";
import { useRef } from "react";
import { plain } from "../franchise/art.mts";
import {
  ageOf,
  clubName,
  clubOf,
  daysBetween,
  group,
  money,
  overall,
  shortDate,
} from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { bidFor, canTalk, payroll, talksWith } from "../franchise/market.mts";
import { bestFree, signings } from "../franchise/moments.mts";
import { listedPositions } from "../franchise/positions.mts";
import { blocker } from "../franchise/season.mts";
import { roleAt } from "../franchise/tradeRole.mts";
import type { League, Player } from "../franchise/types.mts";
import { wantsOf, wantText } from "../franchise/wants.mts";
import { Feature, Figures } from "../ui/Feature";
import { Fit } from "../ui/Fit";
import { Badge } from "../ui/PlayerCard";
import { Crest, Empty, Rating } from "../ui/parts";
import { moveOn, openPlayer, useFranchise, useTab } from "../ui/store";

function sourceLabel(l: League, p: Player) {
  if (!p.real) return "Generated player";
  return l.openingMarket?.assumed.includes(plain(p.name) + p.birth)
    ? "Unassigned in export"
    : "Real player";
}
function Snapshot({ info }: { info: NonNullable<League["openingMarket"]> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => dialog.current?.showModal()}>Opening pool ({info.rows})</button>
      <dialog className="fx-opening-register" aria-labelledby="opening-rows" ref={dialog}>
        <form method="dialog">
          <button>Close</button>
          <h2 id="opening-rows">Opening pool</h2>
        </form>
        <p>December 30, 2026 roster · {info.rows} unassigned records</p>
        <p>
          {info.verified.length} verified free agents and {info.assumed.length} players available by
          roster assumption. An empty team field does not verify real-world contract status. Offers
          and ratings without source data are estimates.
        </p>
        <h3>Outside the opening free-agent pool ({info.held.length})</h3>
        {Array.from(new Set(info.held.map((x) => x.reason))).map((reason) => {
          const rows = info.held.filter((x) => x.reason === reason);
          return (
            <details key={reason}>
              <summary>
                {reason} ({rows.length})
              </summary>
              {rows.map((x, i) => (
                <div key={i}>
                  {x.name} · ID {x.source}
                </div>
              ))}
            </details>
          );
        })}
      </dialog>
    </>
  );
}
const groups = [
  ["Centres", "C"],
  ["Wingers", "W"],
  ["Defensemen", "D"],
  ["Goalies", "G"],
] as const;
/** Free agency as a day at the office: the player everyone talks about, who is left, and who signed */
export function FreeAgency({ l }: { l: League }) {
  const busy = useFranchise((s) => s.busy);
  const open = l.phase === "Free agency";
  const day = daysBetween(seasonDates(l.season).market, l.date) + 1;
  const [source, setSource] = useTab("Free agent source", ["all", "real"] as const);
  const available = bestFree(l, () => true);
  const real = available.filter((p) => p.real);
  const filtered = source === "real" && real.length > 0;
  const pool = filtered ? real : available;
  const boards = groups.map(
    ([name, at]) => [name, pool.filter((p) => group(p.position) === at).slice(0, 14)] as const,
  );
  const all = boards.flatMap(([, list]) => list);
  // Someone with another offer cannot wait, so they come before the best player.
  const top =
    all.filter((p) => bidFor(l, p.id)).sort((a, b) => byVisibleOverall(l, a, b))[0] ??
    [...all].sort((a, b) => byVisibleOverall(l, a, b))[0];
  const news = signings(l);
  if (!top)
    return <Empty>Every free agent has signed. Look at waivers, or trade for a player.</Empty>;
  return (
    <div className="fx-frenzy">
      <Star l={l} p={top} />
      <section
        className="fx-frenzy-board"
        data-real={filtered || undefined}
        aria-label={filtered ? "Real free agents" : "Best available"}
      >
        <header>
          <div>
            <h2>
              {open ? `Free agency, day ${day}` : filtered ? "Real free agents" : "Best available"}
            </h2>
            <small className="fx-muted">
              {filtered ? (
                "Imported identities with estimated contract demands"
              ) : (
                <>
                  {real.length} {l.openingMarket ? "imported" : "real"} &middot;{" "}
                  {available.length - real.length} generated
                </>
              )}
            </small>
          </div>
          {l.openingMarket && <Snapshot info={l.openingMarket} />}
          {real.length > 0 && available.length > real.length && (
            <button onClick={() => setSource(filtered ? "all" : "real")}>
              {filtered ? "Show all" : "Real players"} ({filtered ? available.length : real.length})
            </button>
          )}
          {open && (
            <button disabled={!!busy || !!blocker(l)} onClick={() => void moveOn("day")}>
              Next day
            </button>
          )}
        </header>
        <div>
          {boards
            .filter(([, list]) => !filtered || list.length)
            .map(([name, list]) => (
              <section key={name}>
                <h3>{name}</h3>
                {list.length ? (
                  <Fit as="ul" aria-label={name}>
                    {list.map((p) => (
                      <li key={p.id}>
                        <button
                          aria-current={p === top || undefined}
                          data-rival={!!bidFor(l, p.id) || undefined}
                          onClick={() => openPlayer(p.id)}
                        >
                          <Badge l={l} p={p} size="small" />
                          <span>
                            <strong title={p.name}>{p.name}</strong>
                            <small>
                              {p.real ? "Est. " : ""}
                              {money(talksWith(l, p).demand.salary)},{" "}
                              {viewerKnowledge(l, p) ? "Unconfirmed" : roleAt(l, p, l.user).text}
                            </small>
                          </span>
                          {viewerKnowledge(l, p)?.label ?? <Rating v={overall(p)} />}
                        </button>
                      </li>
                    ))}
                  </Fit>
                ) : (
                  <Empty>None left.</Empty>
                )}
              </section>
            ))}
        </div>
      </section>
      <section className="fx-wire" aria-label="Latest signings">
        <h2>Signed</h2>
        {news.length ? (
          <ol>
            {news.map((m, i) => (
              <li key={m.date + m.text} data-mine={m.clubId === l.user || undefined}>
                <button disabled={!m.p} onClick={() => m.p && openPlayer(m.p.id)}>
                  <Crest club={clubOf(l, m.clubId)} size={34} />
                  <span>
                    <strong>{m.text.split(", ")[0]}</strong>
                    <small>
                      {shortDate(m.date)}. {m.stays ? "Stays, " : ""}
                      {m.text.split(", ").slice(1).join(", ")}
                    </small>
                  </span>
                </button>
                {i === 0 && <span className="sr-only">The newest</span>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="fx-muted">Nobody has signed yet.</p>
        )}
      </section>
    </div>
  );
}
function Star({ l, p }: { l: League; p: Player }) {
  const { demand } = talksWith(l, p),
    rival = bidFor(l, p.id),
    stop = canTalk(l, p, l.user),
    role = viewerKnowledge(l, p) ? "Unconfirmed" : roleAt(l, p, l.user).text,
    space = payroll(l, l.user).space;
  const wants = wantsOf(l, p)
    .slice(0, 2)
    .map((w) => wantText[w.want].toLowerCase());
  return (
    <Feature
      l={l}
      p={p}
      // The light is already the user's: this is who they could be here.
      clubId={rival?.clubId ?? l.user}
      label={sourceLabel(l, p)}
      title={
        <button className="fx-name" onClick={() => openPlayer(p.id)}>
          {p.name}
        </button>
      }
    >
      <p>
        {sourceLabel(l, p)} &middot; {listedPositions(p)}, age {ageOf(l, p)}. Looks for{" "}
        {wants.join(" and ")}.
      </p>
      <Figures
        rows={[
          ["Est. overall", viewerKnowledge(l, p)?.label ?? overall(p)],
          ["With you", role],
          [p.real ? "Est. annual ask" : "Asks a season", money(demand.salary)],
          [demand.years > 1 ? "Years" : "Year", demand.years],
        ]}
      />
      {rival ? (
        <p className="fx-rival">
          {clubName(clubOf(l, rival.clubId))} offer {money(rival.salary)} for {rival.years}{" "}
          {rival.years > 1 ? "years" : "year"}. The player decides on {shortDate(rival.until)}.
        </p>
      ) : (
        demand.salary > space && (
          <p className="fx-rival">
            That is {money(demand.salary - space)} more than your cap space.
          </p>
        )
      )}
      {stop ? (
        <p>{stop}</p>
      ) : (
        <div className="fx-actions">
          <button className="primary" onClick={() => openPlayer(p.id)}>
            {rival ? "Beat the offer" : "Make an offer"}
          </button>
        </div>
      )}
    </Feature>
  );
}
