import { useMemo } from "react";
import { advisers, recallAdvice, verdict } from "../franchise/advice.mts";
import { overall, shortDate } from "../franchise/core.mts";
import { callUp, needsWaivers } from "../franchise/market.mts";
import type { League } from "../franchise/types.mts";
import { act, keep } from "../ui/store";

/** Which affiliate player the user asked about */
export const recallKey = "Recall advice";
const close = () => keep(recallKey, "");
/** Why the recall is not possible right now, or an empty text */
function problem(l: League, id: string) {
  try {
    callUp(l, id);
    return "";
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
/** What the staff think of a recall. The user decides. */
export function RecallAdvice({ l, id }: { l: League; id: string }) {
  const p = l.players[id];
  const list = useMemo(() => recallAdvice(l, id), [l, id]);
  const stopped = useMemo(() => problem(l, id), [l, id]);
  const empty = advisers(p).filter((role) => !list.some((a) => a.staff.role === role));
  return (
    <section className="fx-plan fx-advice" aria-label={`Advice on recalling ${p.name}`}>
      <div className="fx-actions">
        <h2>
          Recall {p.name} ({p.position}, {overall(p)}) to the NHL?
        </h2>
        <b role="status">{verdict(list)}</b>
        <button
          disabled={!!stopped}
          onClick={() => {
            if (act((n) => callUp(n, id), `${p.name} recalled to the NHL.`)) close();
          }}
        >
          Recall to NHL
        </button>
        <button onClick={close}>Close</button>
      </div>
      <ul>
        {list.map((a) => (
          <li key={a.staff.id}>
            <p>
              <b data-yes={a.yes}>{a.yes ? "Yes" : "No"}</b> {a.staff.name},{" "}
              {a.staff.role.toLowerCase()}
            </p>
            <p>{a.why}</p>
            <p className="fx-muted">
              {a.unsure} Ask again on {shortDate(a.again)}.
            </p>
          </li>
        ))}
      </ul>
      <p className="fx-muted">
        {stopped && `Not possible now: ${stopped} `}
        {needsWaivers(l, p) && "Must clear waivers before returning to the AHL. "}
        {empty.length > 0 && `You have no ${empty.join(" and no ").toLowerCase()} to ask. `}
        This is advice only. You decide.
      </p>
    </section>
  );
}
