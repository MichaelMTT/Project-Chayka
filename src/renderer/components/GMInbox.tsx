import { intervalChanges } from "../models/careerReview.mjs";
import { GMJournal } from "./GMJournal";
import { payroll } from "../state/rosterPlan";
import { thresholds, journalKey, dueWithin } from "../models/career.mjs";
import { useState } from "react";
import type { Props } from "../types";
import type { Player } from "../types";
import { depth, keyOf, sessionBoards, issues, slots } from "../models/rosterModel.mjs";
import {
  boards,
  alertKey,
  indexClass,
  pool,
  observed,
  storageKey,
} from "../models/scoutModel.mjs";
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
  const limits = thresholds(career),
    cap = d.overview.cap,
    estimate = payroll(d);
  if (cap && estimate != null && (estimate * 100) / cap >= limits.cap)
    result.push({
      id: JSON.stringify(["cap", d.overview.year, limits.cap]),
      text:
        "Estimated cap usage · " + ((100 * estimate) / cap).toFixed(1) + "%",
      source: "Roster salary model · before retention and other adjustments",
    });
  const rows = depth(d);
  for (const { p, unique, signed } of rows) {
    if (!unique || p.owner !== d.controlledTeam) continue;
    const line = p.stats.find(
      (s) =>
        !s.goalie &&
        s.league === 0 &&
        s.year === d.overview.year &&
        s.game_type === 0 &&
        s.team === p.owner,
    );
    if (
      line &&
      line.values.points != null &&
      line.values.points >= limits.points
    )
      result.push({
        id: JSON.stringify(["points", keyOf(p), line.year, limits.points]),
        text: p.name + " · " + line.values.points + " points",
        source: "Imported NHL regular season · team line",
        p,
      });
    if (p.injury && dueWithin(day, p.injury.back, limits.days))
      result.push({
        id: JSON.stringify(["return", keyOf(p), p.injury.back]),
        text: "Upcoming return · " + p.name + " · " + p.injury.back,
        source: "Saved return date",
        p,
      });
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
    if (signed && p.term <= limits.term)
      result.push({
        id: JSON.stringify(["expiry", keyOf(p), d.overview.year]),
        text: "Expiring · " + p.name,
        source: "Saved contract · " + p.term + " yr remaining",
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
  result.push(...intervalChanges(d));
  for (const m of observed(d)) {
    if (
      d.baseline &&
      d.overview.simulationDate &&
      d.observedChanges?.some(
        (e) =>
          e.field === "Club" &&
          e.name === m.name &&
          e.before === m.before &&
          e.after === m.after,
      )
    )
      continue;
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
  const [until, snooze] = useState(""),
    [sleeping, showSleep] = useState(false);
  const today = d.overview.simulationDate,
    limits = thresholds(career);
  function delay(id: string, date: string) {
    try {
      localStorage.setItem(alertKey(career, id) + "/until", date);
      refresh((n) => n + 1);
    } catch {
      tell("Cannot update snooze.");
    }
  }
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
    .filter((a) => {
      const wake = localStorage.getItem(alertKey(career, a.id) + "/until");
      return dismissed
        ? a.state === "dismissed"
        : a.state !== "dismissed" &&
            Boolean(today && wake && wake > today) === sleeping;
    });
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
            showSleep(false);
            snooze("");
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
      {career && (
        <>
          <GMJournal key={career} career={career} d={d} open={open} />
          <details>
            <summary>Alert thresholds</summary>
            <div className="clubFields">
              {(Object.keys(limits) as (keyof typeof limits)[]).map((k) => (
                <label key={k}>
                  {
                    {
                      points: "Regular points",
                      term: "Expiry within years",
                      days: "Return within days",
                      cap: "Estimated cap %",
                    }[k]
                  }
                  <input
                    type="number"
                    min="0"
                    max="999"
                    value={limits[k]}
                    onChange={(e) => {
                      try {
                        localStorage.setItem(
                          journalKey(career) + "/limits",
                          JSON.stringify({
                            ...limits,
                            [k]: Math.max(
                              0,
                              Math.min(999, Math.round(+e.target.value)),
                            ),
                          }),
                        );
                        refresh((n) => n + 1);
                      } catch {
                        tell("Cannot save thresholds.");
                      }
                    }}
                  />
                </label>
              ))}
            </div>
          </details>
          <div className="clubFields">
            {!dismissed && (
              <button onClick={() => showSleep(!sleeping)}>
                {sleeping ? "Show active" : "Show snoozed"}
              </button>
            )}
            {!dismissed && !sleeping && (
              <>
                <label>
                  Snooze until simulation date
                  <input
                    type="date"
                    value={until}
                    onChange={(e) => snooze(e.target.value)}
                  />
                </label>
                <button onClick={() => rows.forEach((a) => mark(a.id, "read"))}>
                  Read all visible
                </button>
              </>
            )}
            <button
              onClick={() => {
                if (confirm("Update all visible alerts?"))
                  rows.forEach((a) => {
                    delay(a.id, "");
                    mark(a.id, dismissed || sleeping ? "" : "dismissed");
                  });
              }}
            >
              {dismissed || sleeping
                ? "Restore all visible"
                : "Dismiss all visible"}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {career && (
        <p role="status">
          {rows.length}{" "}
          {dismissed ? "dismissed" : sleeping ? "snoozed" : "active"} alerts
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
            {!dismissed && (
              <button
                disabled={!sleeping && (!today || until <= today)}
                onClick={() => delay(a.id, sleeping ? "" : until)}
              >
                {sleeping ? "Wake alert" : "Snooze"}
              </button>
            )}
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
