import { timeline } from "./careerReview.mjs";
import { useMemo, useState } from "react";
import type { Props } from "./Hockey";
import { bests, follow, journalKey } from "./career.mjs";
import { boards, storageKey } from "./scoutModel.mjs";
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
  return (
    <details className="journal">
      <summary>GM journal and post-draft tracking · {career}</summary>
      {error && <p role="alert">{error}</p>}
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
            {n.points != null ? (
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
