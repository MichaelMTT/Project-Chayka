import React, { useRef, useState } from "react";
import { clubView } from "./linkedSkills238.mjs";
import { viewerKnowledge } from "../src/renderer/sim/franchise/viewerKnowledge.mts";
import { attributeEvidence } from "../src/renderer/sim/franchise/attributeEvidence.mts";
import { sprintEvidence } from "./sprintEvidence238.mts";
// A partial pillar describes only covered components. It never authorizes a role or a total.
function pillar(v, k, r) {
  const available = v.evidence.filter((e) => e.pillar === k);
  const seen = available.filter((e) => e.range);
  if (r || !v.source || seen.length < 2 || seen.length < (available.length * 2) / 3) return band(r);
  const mean = (key) => seen.reduce((sum, e) => sum + e.range[key], 0) / seen.length;
  return (
    Math.floor(mean("low")) +
    "-" +
    Math.ceil(mean("high")) +
    " (" +
    seen.length +
    "/" +
    available.length +
    ")"
  );
}
const band = (r) => (r ? r.low + "-" + r.high : "Unknown");
export const fitScore = (l, p) => clubView(l, p.id)?.roles.find((r) => r.fit)?.fit.low ?? null;
function fit(l, p) {
  const best = clubView(l, p.id)?.roles.find((r) => r.fit);
  return best ? best.name + " " + band(best.fit) : "Unknown";
}
function Details({ l, p }) {
  const v = clubView(l, p.id),
    known = viewerKnowledge(l, p),
    plan = sprintEvidence(l, p.id);
  const [filter, set] = useState("");
  const observations = attributeEvidence(l, p);
  const [selection, select] = useState("");
  const role = v?.roles.find((r) => r.name === selection) ?? v?.roles[0];
  const peers =
    role?.fit && v.source
      ? Object.values(l.players)
          .filter(
            (q) =>
              q.id !== p.id &&
              q.clubId === l.user &&
              q.contract &&
              q.status === p.status &&
              q.position === p.position,
          )
          .map((q) => ({
            name: q.name,
            range: clubView(l, q.id)?.roles.find((r) => r.name === role.name)?.fit,
          }))
          .filter((q) => q.range)
          .sort((a, b) => b.range.low - a.range.low || a.name.localeCompare(b.name))
      : [];
  if (!v) return null;
  const lines = v.evidence.filter((e) => !filter || filter === e.pillar);
  return (
    <section
      data-skill-report={p.id}
      style={{
        padding: "10px 12px",
        lineHeight: 1.5,
        textAlign: "left",
        whiteSpace: "normal",
        minWidth: 0,
      }}
    >
      <strong>
        {p.name} &middot; {p.position}
      </strong>
      <div className="fx-muted">
        {v.source ?? "Scouting report"} &middot;{" "}
        {known ? "NHL estimate " + known.label : v.source ? "Club assessment" : "No NHL estimate"}{" "}
        &middot; {l.date}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(104px,1fr))",
          gap: 6,
          margin: "8px 0",
        }}
      >
        {Object.entries(v.categories).map(([k, r]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => set(filter === k ? "" : k)}
            style={{ height: "auto", display: "block", padding: "6px", textAlign: "left" }}
          >
            {k}
            <br />
            <b>{pillar(v, k, r)}</b>
          </button>
        ))}
      </div>
      {v.leagueEstimate && (
        <p>
          League OVR {band(v.leagueEstimate)} / NHL estimate {band(v.nhlEstimate)}
        </p>
      )}
      <b>Role fit</b>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(155px,1fr))",
          gap: 4,
        }}
      >
        {v.roles.map((r) => (
          <span key={r.name}>
            {r.name} &middot; {band(r.fit)}
          </span>
        ))}
      </div>
      <p className="fx-muted">
        {v.source
          ? "Model ranges use broad roster ratings. Fractions show skills covered."
          : "Individual skills require dated scout evidence."}{" "}
        Role fit does not change a player's skills.
      </p>
      {peers.length > 0 && (
        <details>
          <summary>Compare at {p.position}</summary>
          <label>
            Role{" "}
            <select value={role.name} onChange={(e) => select(e.target.value)}>
              {v.roles
                .filter((r) => r.fit)
                .map((r) => (
                  <option key={r.name}>{r.name}</option>
                ))}
            </select>
          </label>
          <div>
            {p.name} {band(role.fit)}
          </div>
          {peers.map((q, i) => (
            <div key={i}>
              {q.name} {band(q.range)}
            </div>
          ))}
          <small>Same position and roster. Overlapping estimates may be equivalent.</small>
        </details>
      )}
      {observations && (
        <details>
          <summary>
            {observations.source} &middot; {observations.date}
          </summary>
          {observations.rows.map((r) => (
            <div key={r.name}>
              {r.name} {r.label} &middot; {r.detail}
            </div>
          ))}
          <small>Outcomes also depend on opportunity and teammates.</small>
        </details>
      )}
      {filter === "Intangibles" && plan && (
        <div>
          {plan.leadership.letter && <div>Leadership role {plan.leadership.letter}</div>}
          {plan.learning.evidence?.positionPractice && (
            <div>Position practice {plan.learning.evidence.positionPractice.games} games</div>
          )}
        </div>
      )}
      {plan?.review && <p>{plan.review}</p>}
      <details key={filter} open={!!filter}>
        <summary>{filter || "Individual skills"}</summary>
        {lines.map((e) => (
          <div key={e.skill} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ textTransform: "capitalize" }}>
              {e.skill.split(".")[1].replace(/([A-Z])/g, " $1")}
            </span>
            <span>{e.range ? e.label + " " + band(e.range) : "Unknown"}</span>
          </div>
        ))}
      </details>
    </section>
  );
}
export function SkillReview({ l, p, where, inline = false }) {
  const ref = useRef(null);
  const [show, set] = useState(false);
  if (!p) return null;
  if (inline)
    return (
      <details
        data-skill-entry={where}
        onToggle={(e) => set(e.currentTarget.open)}
        style={{ margin: "6px 0", minWidth: 0 }}
      >
        <summary style={{ cursor: "pointer" }}>Skills &amp; role fit</summary>
        {show && <Details l={l} p={p} />}
      </details>
    );
  return (
    <>
      <button
        data-skill-entry={where}
        type="button"
        className="fx-name"
        aria-label={"Skills and role fit for " + p.name}
        onClick={(e) => {
          e.stopPropagation();
          set(true);
          ref.current.showModal();
        }}
      >
        {where === "list" ? fit(l, p) : "Skills & role fit"}
      </button>
      <dialog
        ref={ref}
        onClick={(e) => e.stopPropagation()}
        onClose={() => set(false)}
        onKeyDown={(e) => e.stopPropagation()}
        style={{
          background: "var(--panel,#182433)",
          color: "var(--text,#f0f4f9)",
          width: "min(600px,90vw)",
          maxHeight: "80vh",
          overflow: "auto",
          border: "1px solid #667889",
          borderRadius: 6,
          padding: 12,
          margin: "auto",
          fontSize: 14,
        }}
      >
        <button type="button" onClick={() => ref.current.close()} style={{ float: "right" }}>
          Close
        </button>
        {show && <Details l={l} p={p} />}
      </dialog>
    </>
  );
}
