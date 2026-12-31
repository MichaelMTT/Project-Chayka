import { alpine } from "../franchise/abroad.mts";
import { worldLines } from "../franchise/world.mts";
import { shortDate, seasonLabel } from "../franchise/core.mts";
import { playerTransactions } from "../franchise/playerTransactions.mts";
import { receiptParts } from "../franchise/transactions.mts";
import type { League, Player } from "../franchise/types.mts";
import { TeamLink } from "../ui/bits";
import { Panel } from "../ui/Layout";
import { Empty } from "../ui/parts";
import { openPlayer } from "../ui/store";
import "./PlayerTransactions.css";

export function PlayerTransactions({ l, p }: { l: League; p: Player }) {
  const rows = playerTransactions(l, p);
  const overseas = worldLines(l, p).filter(
    (line) =>
      line.gp > 0 &&
      alpine.clubs.includes(line.team) &&
      !(line.season === p.abroad?.season && line.team === p.abroad.team),
  );
  return (
    <Panel
      title="Transactions"
      more={<span className="fx-muted">This save · Newest first</span>}
      className="fx-player-moves"
    >
      {p.status === "retired" && !rows.some((r) => r.kind === "Retirement") && (
        <p>Retired · Date unavailable</p>
      )}
      {p.abroad && (
        <p>
          Overseas placement · {p.abroad.team} · {seasonLabel(p.abroad.season)}
        </p>
      )}
      {overseas.map((line) => (
        <p key={line.season}>
          Overseas appearances · {line.team} · {seasonLabel(line.season)} · {line.gp} GP
        </p>
      ))}
      {rows.length ? (
        <ol aria-label="Player transactions">
          {rows.map((r, i) => {
            const receipt = receiptParts(r).map((part, j) =>
              part.id && part.id !== p.id && l.players[part.id]?.id === part.id ? (
                <button key={j} className="fx-name" onClick={() => openPlayer(part.id!)}>
                  {part.text}
                </button>
              ) : (
                part.text
              ),
            );
            return (
              <li key={i}>
                <time dateTime={r.date}>
                  {/^\d{4}-\d\d-\d\d$/.test(r.date)
                    ? shortDate(r.date) + ", " + r.date.slice(0, 4)
                    : r.date}
                </time>
                <strong>{r.kind}</strong>
                <div className="move-clubs">
                  {r.clubs.map((id) =>
                    l.clubs.some((c) => c.id === id) ? <TeamLink key={id} l={l} id={id} /> : null,
                  )}
                </div>
                <div>
                  {r.kind === "Trade" ? (
                    <details>
                      <summary>Trade details</summary>
                      {receipt}
                    </details>
                  ) : (
                    receipt
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <Empty>No dated transactions recorded for this player.</Empty>
      )}
      <p className="fx-muted">
        Only records linked by player ID are shown. Name-only entries and unverified pre-career
        history are omitted.
      </p>
    </Panel>
  );
}
