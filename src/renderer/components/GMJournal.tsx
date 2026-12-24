import { timeline, unrecorded, intervalChanges } from "../models/careerReview.mjs";
import { useMemo, useState } from "react";
import type { Props } from "../types";
import { bests, follow, journalKey } from "../models/career.mjs";
import { boards, storageKey } from "../models/scoutModel.mjs";
type Note = {
  kind: string;
  text: string;
  year: number | null;
  day: string | null;
  done: boolean;
  points?: number;
  games?: number;
};
type Journal = { items: Note[]; links: Record<string, string> };
export function GMJournal({ d, open, career }: Props & { career: string }) {
  const key = journalKey(career);
  const [raw, set] = useState(() => localStorage.getItem(key)),
    [text, type] = useState(""),
    [filter, view] = useState("All"),
    [kind, choose] = useState("Objective"),
    [error, tell] = useState("");
  const byBirth = useMemo(() => {
    const groups = new Map<string | null, typeof d.players>();
    for (const p of d.players) {
      const list = groups.get(p.bio.birth) ?? [];
      list.push(p);
      groups.set(p.bio.birth, list);
    }
    return groups;
  }, [d]);
  const interval = useMemo(() => intervalChanges(d), [d]);
  const [field, setField] = useState("");
  const [shown, showMore] = useState(30);
  const filtered = interval.filter((r) => !field || field === r.field);
  let j: Journal;
  try {
    j = JSON.parse(raw ?? '{"items":[],"links":{}}');
    if (!Array.isArray(j.items) || !j.links) throw Error();
  } catch {
    return <p role="alert">Journal unavailable. Existing data preserved.</p>;
  }
  const { year, simulationDate: day, season } = d.overview;
  const club = season.records.find((r) => r.team === d.controlledTeam);
  function save(next: Journal) {
    try {
      if (localStorage.getItem(key) !== raw)
        throw Error("Changed elsewhere. Reopen career.");
      const value = JSON.stringify(next);
      localStorage.setItem(key, value);
      set(value);
      tell("");
    } catch (e) {
      tell(String(e));
    }
  }
  function add(note: Note) {
    save({ ...j, items: [note, ...j.items] });
  }
  function patch(i: number, changes: Partial<Note>) {
    save({
      ...j,
      items: j.items.map((n, k) => (k === i ? { ...n, ...changes } : n)),
    });
  }
  function download() {
    const link = document.createElement("a");
    link.download = "gm-journal.json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ schema: 1, career, ...j })], {
        type: "application/json",
      }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  const observations = j.items.flatMap((n) =>
    n.year != null && n.points != null
      ? [{ year: n.year, points: n.points }]
      : [],
  );
  const records = bests(observations);
  const pending = unrecorded(d, j.items, interval);
  return (
    <details className="journal">
      <summary>GM journal and post-draft tracking · {career}</summary>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Observed organization changes · {interval.length}</summary>
        <p>
          Changes between imports can include manual edits. Only record this
          interval if both snapshots belong to {career}. Same-day changes are
          included.
        </p>
        {interval.length ? (
          <>
            <label>
              Review field
              <select
                value={field}
                onChange={(e) => {
                  setField(e.target.value);
                  showMore(30);
                }}
              >
                <option value="">All fields</option>
                {Array.from(new Set(interval.map((r) => r.field))).map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
            <button
              disabled={!pending.length}
              onClick={() => {
                if (
                  confirm(
                    "Record all " +
                      pending.length +
                      " new observations in " +
                      career +
                      "?",
                  )
                )
                  save({ ...j, items: [...pending, ...j.items] });
              }}
            >
              Record full interval · {pending.length} new
            </button>
            <p role="status">
              {Math.min(shown, filtered.length)} of {filtered.length} changes
              shown · Recording includes all fields.
            </p>
            {filtered.slice(0, shown).map((row) => (
              <p key={row.id}>
                {row.detail}{" "}
                {row.p && (
                  <button onClick={() => open(row.p!)}>
                    Profile · {row.p.name}
                  </button>
                )}
              </p>
            ))}
            {filtered.length > shown && (
              <button onClick={() => showMore((n) => n + 30)}>
                Show 30 more changes
              </button>
            )}
          </>
        ) : (
          <p>
            No organization changes with a verified date interval in this
            import.
          </p>
        )}
      </details>
      <p>
        Imported standings ·{" "}
        {club
          ? club.points +
            " points in " +
            (club.wins + club.losses + club.otl) +
            " games"
          : "Unavailable"}
      </p>
      <button
        disabled={
          !club ||
          year == null ||
          j.items.some(
            (n) =>
              n.points === club?.points &&
              n.year === year &&
              n.day === day &&
              n.kind === "Observation",
          )
        }
        onClick={() =>
          club &&
          add({
            kind: "Observation",
            text:
              d.teams[club.team] +
              " · " +
              club.wins +
              " W / " +
              club.losses +
              " L / " +
              club.otl +
              " OTL",
            year,
            day,
            points: club.points,
            games: club.wins + club.losses + club.otl,
            done: false,
          })
        }
      >
        Record imported standings
      </button>
      <p>
        Observed career best ·{" "}
        {records.length
          ? Math.max(...records.map((r) => r[1])) + " standings points"
          : "No sample"}{" "}
        · {observations.length} snapshots across {records.length} seasons.
        Partial seasons possible. Totals never accumulate across imports.
      </p>
      {records.map(([y, v]) => (
        <p key={y}>
          {y} · Observed high {v} points ·{" "}
          {observations.filter((x) => x.year === y).length} observations
        </p>
      ))}
      <div className="clubFields">
        <label>
          Entry type
          <select value={kind} onChange={(e) => choose(e.target.value)}>
            {["Objective", "Note", "Season summary", "Milestone"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Journal entry
          <textarea
            maxLength={4000}
            value={text}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <button
          disabled={!text.trim()}
          onClick={() => {
            add({ kind, text, day, year, done: false });
            type("");
          }}
        >
          Add personal entry
        </button>
        <button onClick={download}>Export journal JSON</button>
        <label>
          Timeline filter
          <select value={filter} onChange={(e) => view(e.target.value)}>
            {Array.from(new Set(["All", ...j.items.map((n) => n.kind)])).map(
              (k) => (
                <option key={k}>{k}</option>
              ),
            )}
          </select>
        </label>
      </div>
      <details>
        <summary>Career timeline · Season summaries</summary>
        {timeline(j.items).map((r) => (
          <div key={r.year}>
            {r.gap && <p>Missing observations · {r.gap.join("–")}</p>}
            <h3>{r.year}</h3>
            <p>
              Observed high · {r.high ?? "Unavailable"} points · {r.samples}{" "}
              snapshots
            </p>
            {r.changes.length > 0 && (
              <details>
                <summary>Observed changes · {r.changes.length}</summary>
                {r.changes.map((n, i) => (
                  <p key={i}>{n.text}</p>
                ))}
              </details>
            )}
            {r.notes.map((n, i) => (
              <p key={i}>
                Personal {n.kind} · {n.day ?? "Undated"} · {n.text}
              </p>
            ))}
          </div>
        ))}
        <p>
          {j.items.filter((n) => n.year == null).length} entries without a
          season remain in the journal.
        </p>
      </details>
      {j.items.map((n, i) =>
        filter === "All" || filter === n.kind ? (
          <fieldset key={j.items.length - i}>
            <legend>
              {[n.day ?? n.year, n.kind].filter(Boolean).join(" · ")}
            </legend>
            {n.kind === "Observed change" ? (
              <p>Observed between imports · {n.text}</p>
            ) : n.points != null ? (
              <p>
                Imported · {n.text} · {n.points} points
              </p>
            ) : (
              <label>
                Personal entry
                <textarea
                  value={n.text}
                  maxLength={4000}
                  onChange={(e) => patch(i, { text: e.target.value })}
                />
              </label>
            )}
            {n.kind === "Objective" && (
              <label>
                <input
                  type="checkbox"
                  checked={n.done}
                  onChange={(e) => patch(i, { done: e.target.checked })}
                />{" "}
                Completed
              </label>
            )}
          </fieldset>
        ) : null,
      )}
      <h3>Post-draft tracking</h3>
      <p>
        Matches use ID, birth date and name. Missing draft history cannot
        establish undrafted status. Confirm any changed identity. Board notes
        remain intact.
      </p>
      {boards()
        .filter((b) => b.career === career)
        .map((b) => (
          <details key={storageKey(b)}>
            <summary>
              {b.year} · {b.name}
            </summary>
            {Array.from(
              new Set([...b.picks, ...b.entries.map((e) => e.id)]),
            ).map((id) => {
              const { match, choices } = follow(
                  id,
                  byBirth.get(JSON.parse(id)[1]) ?? [],
                ),
                link = JSON.stringify([storageKey(b), id]);
              const confirmed = choices.find(
                (p) => JSON.stringify([d.version, p.offset]) === j.links[link],
              );
              const p = match ?? confirmed,
                rank = b.picks.indexOf(id) + 1;
              const history = p?.bio.draft?.startsWith(b.year + " ")
                ? p.bio.draft
                : null;
              return (
                <fieldset key={id}>
                  <legend>
                    {JSON.parse(id)[2]} · Mock {rank || "Unselected"}
                  </legend>
                  <p>
                    {history ?? (p ? "No verified selection" : "Unresolved")} ·{" "}
                    {b.entries.find((e) => e.id === id)?.notes}
                  </p>
                  {rank > 0 && history && /Pick \d+$/.test(history) && (
                    <p>
                      Recorded pick minus mock rank ·{" "}
                      {Number(history.split("Pick ").pop()) - rank}
                    </p>
                  )}
                  {confirmed && (
                    <button
                      onClick={() => {
                        if (
                          confirm(
                            "Remove this snapshot link? Notes and mock picks will stay on the original board.",
                          )
                        ) {
                          const links = { ...j.links };
                          delete links[link];
                          save({ ...j, links });
                        }
                      }}
                    >
                      Undo confirmation
                    </button>
                  )}
                  {p ? (
                    <button onClick={() => open(p)}>Profile · {p.name}</button>
                  ) : (
                    choices.map((q) => (
                      <button
                        key={q.offset}
                        onClick={() => {
                          if (
                            confirm(
                              "Link this record for the current snapshot only?",
                            )
                          )
                            save({
                              ...j,
                              links: {
                                ...j.links,
                                [link]: JSON.stringify([d.version, q.offset]),
                              },
                            });
                        }}
                      >
                        Confirm {q.name} · {q.bio.birth ?? "Birth unknown"} ·{" "}
                        {q.position} · {d.teams[q.team]} #{q.playerId}
                      </button>
                    ))
                  )}
                </fieldset>
              );
            })}
          </details>
        ))}
    </details>
  );
}
