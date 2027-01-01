import { useState } from "react";
import {
  draftInterviews,
  conductDraftInterview,
  setDraftInterviewMode,
  draftInterviewQuestions,
} from "../franchise/draftInterviews.mts";
import { availableAtDraft } from "../franchise/draftEligibility.mts";
import { longDate } from "../franchise/core.mts";
import type { League, Player } from "../franchise/types.mts";
import { act } from "./store";

export function Interview({ l, p }: { l: League; p: Player }) {
  const [topic, setTopic] = useState<keyof typeof draftInterviewQuestions>("coaching");
  if (l.level || (!l.draftInterviewBook && p.status !== "pool")) return null;
  const state = draftInterviews(l);
  const report = [...state.reports].reverse().find((r) => r.playerId === p.id);
  const open = state.open && availableAtDraft(l, p);
  if (!report && !open) return null;
  const current = report?.year === state.year;
  const scout = l.staff.find((s) => s.id === (report?.scoutId ?? state.scoutId));
  return (
    <section aria-label="Draft interview">
      <h3>Draft interview</h3>
      {report && (
        <>
          <p>
            <strong>{longDate(report.date)}</strong> ·{" "}
            {report.mode === "manual" ? "Manual" : "Scouts"} · {report.confidence} confidence
          </p>
          <p>{draftInterviewQuestions[report.topic]}</p>
          <p>{report.note}</p>
          <p className="fx-muted">{report.evidence}</p>
        </>
      )}
      {open && (
        <>
          <p>
            {state.remaining} left through {longDate(state.closes)} · One per day
            {scout ? " · " + scout.name : ""}
          </p>
          <label>
            <input
              type="checkbox"
              checked={state.mode === "delegated"}
              onChange={(e) => {
                const mode = e.target.checked ? "delegated" : "manual";
                act((n) => setDraftInterviewMode(n, mode));
              }}
            />{" "}
            Let scouts schedule interviews
          </label>
          <p className="fx-muted">Each interview costs one scouting visit the following day.</p>
          {state.mode === "delegated" && (
            <p className="fx-muted">Scouts can use remaining slots in the final four days.</p>
          )}
          {!current &&
            (state.reason ? (
              <p>{state.reason}</p>
            ) : (
              state.playerIds.includes(p.id) && (
                <div className="fx-interview">
                  <label>
                    Interview topic
                    <select
                      aria-label="Interview topic"
                      value={topic}
                      onChange={(e) =>
                        setTopic(e.target.value as keyof typeof draftInterviewQuestions)
                      }
                    >
                      <option value="coaching">Coaching</option>
                      <option value="role">Role</option>
                      <option value="adversity">Adversity</option>
                    </select>
                  </label>
                  <p>{draftInterviewQuestions[topic]}</p>
                  {p.real && (
                    <p className="fx-muted">
                      Coverage review only. No verified interview response is available.
                    </p>
                  )}
                  <button onClick={() => act((n) => conductDraftInterview(n, p.id, topic))}>
                    Hold interview
                  </button>
                </div>
              )
            ))}
        </>
      )}
    </section>
  );
}
