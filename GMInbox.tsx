import { useState } from "react";
import type { Props } from "./Hockey";
import type { Player } from "./main";
import { depth, keyOf, sessionBoards, issues, slots } from "./rosterModel.mjs";
import {
  boards,
  alertKey,
  indexClass,
  pool,
  observed,
  storageKey,
} from "./scoutModel.mjs";
type Alert = { id: string; text: string; source: string; p?: Player };
function alerts(d: Props["d"], career: string) {
  const result: Alert[] = [],
    day = d.overview.simulationDate;
  for (const b of boards().filter((b) => b.career === career)) {
    const index = indexClass(pool(d.players, b.year));
    for (const e of b.entries)
      if (
        day &&
        e.due &&
        e.due <= day &&
        ["Assigned", "Watched"].includes(e.status)
      ) {
        const p = index.get(e.id);
        result.push({
          id: JSON.stringify([storageKey(b), e.id, e.due]),
          text: "Review due · " + e.due + " · " + JSON.parse(e.id)[2],
          source:
            "Scouting · " +
            b.year +
            " / " +
            b.name +
            " · " +
            e.status +
            " · " +
            e.notes,
          p: p ?? undefined,
        });
      }
  }
  const rows = depth(d);
  for (const { p, unique, signed } of rows) {
    if (!unique || p.owner !== d.controlledTeam) continue;
    if (p.injury)
      result.push({
        id: JSON.stringify(["injury", keyOf(p), p.injury.start, p.injury.back]),
        text: [
          "Injury",
          p.name,
          p.injury.start,
          p.injury.back && "Return on record " + p.injury.back,
        ]
          .filter(Boolean)
          .join(" · "),
        source: "Saved injury record",
        p,
      });
    if (signed && p.term === 1)
      result.push({
        id: JSON.stringify(["expiry", keyOf(p), d.overview.year]),
        text: "Expiring · " + p.name,
        source: "Saved contract · 1 year remaining",
        p,
      });
  }
  const plans = sessionBoards.get(d);
  if (plans)
    for (const c of ["NHL", "AHL"] as const) {
      const warnings = issues(
        rows.filter((r) => r.group.startsWith(c)).map((r) => r.p),
        plans[c],
      );
      const gaps = slots.slice(0, 20).filter((s) => warnings[s]);
      if (gaps.length)
        result.push({
          id: JSON.stringify([c, warnings, plans[c]]),
          text: c + " lineup · " + gaps.length + " gaps",
          source:
            "Roster → Line boards · " +
            gaps.map((s) => s + " " + warnings[s]).join(", "),
        });
    }
  for (const m of observed(d)) {
    const matches = d.players.filter(
      (p) => p.name === m.name && d.teams[p.team] === m.after,
    );
    result.push({
      id: JSON.stringify(["move", m.name, m.before, m.after, m.observed]),
      text: ["Observed roster change", m.name, m.observed]
        .filter(Boolean)
        .join(" · "),
      source: m.before + " → " + m.after + " · Transaction type unconfirmed",
      p: matches.length === 1 ? matches[0] : undefined,
    });
  }
  return Array.from(new Map(result.map((a) => [a.id, a])).values());
}
export function GMInbox({ d, open }: Props) {
  const [name, type] = useState(""),
    [career, choose] = useState(""),
    [dismissed, view] = useState(false),
    [, refresh] = useState(0),
    [error, tell] = useState("");
  const items = career ? alerts(d, career) : [];
  function mark(id: string, state: string) {
    try {
      localStorage.setItem(alertKey(career, id), state);
      refresh((n) => n + 1);
    } catch {
      tell("Unable to save inbox status.");
    }
  }
  const rows = items
    .map((a) => ({ ...a, state: localStorage.getItem(alertKey(career, a.id)) }))
    .filter((a) => (a.state === "dismissed") === dismissed);
  return (
    <details className="clubTools">
      <summary>GM inbox · {career || "Select career"}</summary>
      <p>
        Enter the same local career name used in Scouting. Alerts reflect saved
        records and active local boards. A roster change alone does not
        establish a trade.
      </p>
      <div className="clubFields">
        <label>
          Inbox career
          <input
            list="inbox-careers"
            maxLength={60}
            value={name}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <datalist id="inbox-careers">
          {Array.from(new Set(boards().map((b) => b.career))).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
        <button
          disabled={!name.trim()}
          onClick={() => {
            choose(name.trim());
            view(false);
          }}
        >
          Open inbox
        </button>
        {career && (
          <button onClick={() => view(!dismissed)}>
            {dismissed ? "Show active" : "Show dismissed"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {career && (
        <p role="status">
          {rows.length} {dismissed ? "dismissed" : "active"} alerts
        </p>
      )}
      {rows.map((a) => (
        <details key={a.id}>
          <summary>
            {!a.state ? "Unread · " : ""}
            {a.text}
          </summary>
          <p>{a.source}</p>
          <div className="clubFields">
            {a.p && <button onClick={() => open(a.p!)}>Open player</button>}
            {!dismissed && (
              <button onClick={() => mark(a.id, a.state ? "" : "read")}>
                {a.state ? "Mark unread" : "Mark read"}
              </button>
            )}
            <button onClick={() => mark(a.id, dismissed ? "" : "dismissed")}>
              {dismissed ? "Restore alert" : "Dismiss alert"}
            </button>
          </div>
        </details>
      ))}
    </details>
  );
}
