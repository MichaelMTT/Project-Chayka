import { useMemo } from "react";
import { absence } from "../franchise/absence.mts";
import { overall } from "../franchise/core.mts";
import { callUp } from "../franchise/market.mts";
import type { League, Player } from "../franchise/types.mts";
import { Badge } from "./PlayerCard";
import { act, openPage, openPlayer } from "./store";

/** Below a message about an injury: what the club loses, and the ways to answer it */
export function AbsencePlan({ l, p }: { l: League; p: Player }) {
  const a = useMemo(() => absence(l, p), [l, p]);
  if (!a) return null;
  const [least, most] = a.games;
  return (
    <section className="fx-absence" aria-label={`Without ${p.name}`}>
      <h3>What it costs you</h3>
      <dl className="fx-facts">
        <div>
          <dt>Games missed</dt>
          <dd>{least === most ? most : `${least} to ${most}`}</dd>
        </div>
        {a.place && (
          <div>
            <dt>Leaves open</dt>
            <dd>{a.place[0].toUpperCase() + a.place.slice(1)}</dd>
          </div>
        )}
        {a.into && (
          <div>
            <dt>Comes into the lineup</dt>
            <dd>
              <button className="fx-name" onClick={() => openPlayer(a.into!.id)}>
                {a.into.name}, {overall(a.into)}
              </button>
            </dd>
          </div>
        )}
      </dl>
      <h3>Your options</h3>
      <ul className="fx-options">
        <li>
          <span>
            <strong>Keep going with who you have</strong>
            <small>Check who moves up before the next game.</small>
          </span>
          <button onClick={() => openPage("Coaching", "Lines")}>Set lines</button>
        </li>
        {a.calls.map((q) => (
          <li key={q.id}>
            <Badge l={l} p={q} size="small" />
            <span>
              <strong>
                {q.name}, {overall(q)}
              </strong>
              <small>
                {a.full ? "Your roster is full. Open a spot first." : "Ready in the AHL."}
              </small>
            </span>
            <button
              disabled={a.full}
              aria-label={`Recall ${q.name}`}
              onClick={() => act((x) => callUp(x, q.id), `${q.name} recalled to the NHL.`)}
            >
              Recall
            </button>
          </li>
        ))}
        {l.phase !== "Playoffs" && (
          <li>
            <span>
              <strong>Trade for a replacement</strong>
              <small>See who other teams would let go.</small>
            </span>
            <button onClick={() => openPage("Trades", "Offers")}>See who is available</button>
          </li>
        )}
      </ul>
    </section>
  );
}
