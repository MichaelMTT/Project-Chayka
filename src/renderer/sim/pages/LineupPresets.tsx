import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  applyPreset,
  declineProspectRecommendation,
  lineupPresets,
  previewPreset,
  prospectRecommendation,
  type PresetPreview,
} from "../franchise/lineupPresets.mts";
import type { League } from "../franchise/types.mts";
import { coach } from "../ui/store";
import { mmss } from "./IceTime";
import "./lineupPresets.css";

export function LineupPresets({ l }: { l: League }) {
  const offer = useMemo(() => prospectRecommendation(l), [l]);
  const [review, setReview] = useState<{ preview: PresetPreview | null } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = !!review;
  useLayoutEffect(() => {
    if (!open) return;
    const d = dialog.current!,
      origin = trigger.current;
    d.showModal();
    return () => {
      d.close();
      origin?.focus({ preventScroll: true });
    };
  }, [open]);
  const v = review?.preview;
  const names = (ids: string[]) => ids.map((id) => l.players[id].name).join(", ");
  const gains = offer && v?.preset === "Develop Prospects" ? offer.gains : [];
  return (
    <>
      <button
        ref={trigger}
        onClick={() => setReview({ preview: offer?.preview ?? previewPreset(l, "Win Now") })}
        aria-haspopup="dialog"
      >
        {offer ? "Recommended · Develop Prospects" : "Lineup presets"}
      </button>
      {review && (
        <dialog
          className="lineup-presets"
          ref={dialog}
          aria-labelledby="preset-title"
          onCancel={(e) => {
            e.preventDefault();
            setReview(null);
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <header>
            <h2 id="preset-title">Lineup presets</h2>
            {lineupPresets.map((p) => (
              <button
                key={p}
                aria-pressed={p === v?.preset}
                onClick={() => setReview({ preview: previewPreset(l, p) })}
              >
                {p}
              </button>
            ))}
            <button onClick={() => setReview(null)}>Cancel</button>
          </header>
          {v ? (
            <>
              <div
                className="preset-overview"
                role="region"
                aria-label="Strategy preview"
                tabIndex={0}
                key={v.preset}
              >
                <p>
                  {v.reason}{" "}
                  {v.manual ? "Replaces your manual lineup" : "Switches to a manual lineup"} and
                  sets ice time. Keeps goalies, instructions and locked spots.
                </p>
                {offer && !!gains.length && (
                  <section>
                    <strong>
                      Coach recommendation ·{" "}
                      {offer.status === "Eliminated"
                        ? "Eliminated from playoff contention"
                        : "Playoff spot at risk"}
                    </strong>
                    <p>
                      {offer.points} points · Current cutoff {offer.cutoff} · {offer.remaining}{" "}
                      games left · {offer.possible} points available
                    </p>
                    <p>
                      Projected to gain at least two minutes per game:{" "}
                      {names(gains.map((g) => g.playerId))}.
                    </p>
                    <button
                      onClick={() => {
                        if (
                          coach(
                            l,
                            (n) => declineProspectRecommendation(n, offer),
                            "Recommendation dismissed for this season.",
                          )
                        )
                          setReview(null);
                      }}
                    >
                      Decline for this season
                    </button>
                  </section>
                )}
                <p>
                  <b>New scratches</b> · {names(v.displaced) || "None"}
                </p>
                {!!v.locks.length && (
                  <p>
                    <b>Locked</b> ·{" "}
                    {v.locks
                      .map(
                        (s) => l.players[s.playerId].name + (s.reason ? " (" + s.reason + ")" : ""),
                      )
                      .join(", ")}
                  </p>
                )}
                {!!v.promiseRisks.length && (
                  <p className="preset-risk">
                    <b>Promises at risk</b> · {names(v.promiseRisks)}
                  </p>
                )}
                <table aria-label="Projected skater roles and ice time per game">
                  <thead>
                    <tr>
                      <th>Skater</th>
                      <th>Current role</th>
                      <th>Proposed role</th>
                      <th>Current target</th>
                      <th>Projected TOI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.changes.map((r) => (
                      <tr key={r.playerId}>
                        <th scope="row">{l.players[r.playerId].name}</th>
                        <td>{r.from}</td>
                        <td>{r.to}</td>
                        <td>{mmss(r.before)}</td>
                        <td>{mmss(r.after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer>
                <span>Projected minutes per game. No roster moves.</span>
                <button
                  className="primary"
                  onClick={() => {
                    coach(
                      l,
                      (n) => applyPreset(n, v),
                      v.preset + " applied. Manual lineup and ice time updated.",
                    );
                    setReview(null);
                  }}
                >
                  Apply {v.preset}
                </button>
              </footer>
            </>
          ) : (
            <p>Unable to build this lineup. Check player availability or select another preset.</p>
          )}
        </dialog>
      )}
    </>
  );
}
