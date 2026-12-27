import { useMemo, useState } from "react";
import { letAssistantRun, rosterPlan, type Step } from "../franchise/assistant.mts";
import { overall } from "../franchise/core.mts";
import type { League } from "../franchise/types.mts";
import { act, openPlayer } from "../ui/store";

const does: Record<Step["kind"], string> = {
  recall: "Call up",
  sign: "Sign for the minimum",
  down: "Send down",
  waivers: "Put on waivers",
};
/** The assistant's moves. Nothing happens before the user says yes. */
export function RosterPlan({ l, close }: { l: League; close: () => void }) {
  const [refused, setRefused] = useState<string[]>([]);
  const plan = useMemo(() => rosterPlan(l, refused), [l, refused]);
  const flip = (id: string) =>
    setRefused((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  const wire = plan.steps.filter((s) => s.kind === "waivers").length;
  return (
    <section className="fx-plan" aria-label="The assistant's plan">
      <h2>What the assistant would do</h2>
      {!plan.steps.length && !refused.length && !plan.left && (
        <p>Nothing. Your roster is legal and you can dress a team.</p>
      )}
      <ul>
        {plan.steps.map((s) => {
          const p = plan.after.players[s.playerId];
          return (
            <li key={s.playerId + s.kind}>
              <label>
                <input
                  type="checkbox"
                  checked
                  // Someone brought in from a lower league has nobody to take the place.
                  disabled={!l.players[p.id]}
                  onChange={() => flip(p.id)}
                />{" "}
                <b>{does[s.kind]}</b>
              </label>{" "}
              {l.players[p.id] ? (
                <button className="fx-name" onClick={() => openPlayer(p.id)}>
                  {p.name}
                </button>
              ) : (
                p.name
              )}{" "}
              ({p.position}, {overall(p)}). <span className="fx-muted">{s.reason}</span>
            </li>
          );
        })}
        {refused.map((id) => (
          <li key={id}>
            <label>
              <input type="checkbox" checked={false} onChange={() => flip(id)} /> Leave{" "}
              {l.players[id].name} where the player is
            </label>
          </li>
        ))}
      </ul>
      {plan.left && <p role="status">{plan.left}</p>}
      {wire > 0 && (
        <p>
          Another club may claim {wire === 1 ? "the player" : "any of the players"} on waivers by
          tomorrow. You cannot take that back.
        </p>
      )}
      <div className="fx-actions">
        <button
          className="primary"
          disabled={!plan.steps.length}
          onClick={() => {
            if (act(() => plan.after, "The assistant made the moves.")) close();
          }}
        >
          {plan.steps.length === 1 ? "Make this move" : `Make these ${plan.steps.length} moves`}
        </button>
        <button onClick={close}>Close</button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={!l.assistant?.off}
          onChange={(e) => act((n) => letAssistantRun(n, e.target.checked))}
        />{" "}
        Let the assistant do this while you simulate a week or more. It never puts a player of yours
        on waivers then, except someone it called up itself.
      </label>
    </section>
  );
}
