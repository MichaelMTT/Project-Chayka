import { useMemo, useState } from "react";
import { CampReview } from "../ui/CampReview";
import { Sure } from "../ui/Sure";
import {
  applyRosterPlan,
  stepsText,
  toggleKeep,
  letAssistantRun,
  rosterPlan,
  type Step,
} from "../franchise/assistant.mts";
import { floorReview } from "../franchise/campCompetition.mts";
import { overall, money } from "../franchise/core.mts";
import type { League } from "../franchise/types.mts";
import { act, openPlayer } from "../ui/store";

const does: Record<Step["kind"], string> = {
  recall: "Recall to NHL",
  sign: "Sign for the minimum",
  down: "Assign to AHL",
  waivers: "Place on waivers",
};
/** The assistant's moves. Nothing happens before the user says yes. */
export function RosterPlan({ l, close }: { l: League; close: () => void }) {
  const [refused, setRefused] = useState<string[]>([]);
  const plan = useMemo(() => rosterPlan(l, refused), [l, refused]);
  const flip = (id: string) =>
    setRefused((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  const gap = floorReview(plan.after);
  const wire = plan.steps.filter((s) => s.kind === "waivers").map((s) => s.playerId);
  const signings = plan.steps.filter((s) => s.kind === "sign");
  const approval = plan.steps
    .filter((s) => s.kind === "sign" || s.kind === "waivers")
    .map((s) => s.playerId);
  const question = [
    ...signings.map(({ playerId }) => {
      const player = plan.after.players[playerId];
      return (
        "Sign " +
        player.name +
        " for one year at $" +
        player.contract!.salary.toLocaleString("en-US") +
        "? This one-way contract pays the same salary in the NHL and AHL."
      );
    }),
    ...(wire.length
      ? [
          "Put " +
            wire.map((id) => plan.after.players[id].name).join(", ") +
            " on waivers? Another team can claim them by tomorrow. You cannot undo this.",
        ]
      : []),
  ].join(" ");
  return (
    <section className="fx-plan" aria-label="The assistant's plan">
      <h2>What the assistant would do</h2>
      {!plan.steps.length && !refused.length && !plan.left && !gap && (
        <p>No proposed moves. Check payroll and set your lines before the next game.</p>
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
              ({p.position}, {overall(p)}). <span className="fx-muted">{s.reason}</span>{" "}
              {s.kind === "waivers" && (
                <button
                  onClick={() =>
                    act(
                      (n) => toggleKeep(n, p.id),
                      p.name + " protected from assistant assignments.",
                    )
                  }
                >
                  Protect {p.name}
                </button>
              )}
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
      {gap && (
        <p role="status">
          {plan.steps.length ? "After these moves, the club would be" : "The club is"}{" "}
          {money(gap.shortfall)} below the salary floor.{" "}
          {gap.insufficient
            ? "Recalls alone cannot cover it. Review signings or trades."
            : "Review available recalls and recheck payroll."}
          {!plan.steps.length &&
            gap.options.slice(0, 3).map(({ player, charge }) => (
              <span key={player.id}>
                {" "}
                <button className="fx-name" onClick={() => openPlayer(player.id)}>
                  {player.name}
                </button>{" "}
                (+{money(charge)})
              </span>
            ))}
        </p>
      )}
      {plan.left && <p role="status">{plan.left}</p>}
      {wire.length > 0 && (
        <p>
          Players on waivers must clear before assignment to the AHL. Uncheck a move to see an
          alternative. Choose Protect to keep the player up until you change that choice on their
          profile.
        </p>
      )}
      <div className="fx-actions">
        <Sure
          key={JSON.stringify([l.id, l.date, plan.steps, refused])}
          disabled={!plan.steps.length || !!plan.blocked}
          when={approval.length > 0}
          ask={question}
          yes="Approve these moves once"
          run={() => {
            if (
              act(
                (n) => applyRosterPlan(n, refused, plan, approval),
                stepsText(plan.after, plan.steps),
              )
            )
              close();
          }}
        >
          {wire.length
            ? "Review waiver risk"
            : signings.length
              ? "Review emergency contract"
              : plan.steps.length === 1
                ? "Make this move"
                : "Make these " + plan.steps.length + " moves"}
        </Sure>
        <button onClick={close}>Close</button>
      </div>
      <label>
        <input
          type="checkbox"
          checked={!l.assistant?.off}
          onChange={(e) => act((n) => letAssistantRun(n, e.target.checked))}
        />{" "}
        Let the roster assistant recall players and make waiver-free assignments when simulating a
        week or more. Contracts and waivers always need your approval.
      </label>
      <CampReview l={l} refused={refused} />{" "}
    </section>
  );
}
