import { useState } from "react";
import type { Tools } from "./ScoutBoard";
import type { Player } from "../types";
import {
  parseBoard,
  maxBytes,
  prospectKey,
  type Board,
} from "../models/scoutModel.mjs";
export function BoardActions({ b, index, save, open, reveal, d }: Tools) {
  const [ids, set] = useState<string[]>([]),
    [pending, preview] = useState<Board>(),
    [error, tell] = useState("");
  const players = b.entries
    .map((e) => index.get(e.id))
    .filter((p): p is Player => !!p);
  const selected = players.filter((p) => ids.includes(prospectKey(p)));
  const shared = Object.keys(selected[0]?.bio.attributes ?? {}).filter((k) =>
    selected.every((p) => Number.isFinite(p.bio.attributes[k])),
  );
  async function read(file?: File) {
    preview(undefined);
    tell("");
    if (!file) return;
    try {
      if (file.size > maxBytes) throw Error("Board exceeds 1 MiB.");
      const board = parseBoard(await file.text());
      if (board.year !== b.year || board.career !== b.career)
        throw Error("Select the matching career and year first.");
      preview(board);
    } catch (e) {
      tell(String(e));
    }
  }
  function download() {
    const link = document.createElement("a");
    link.download = "scouting-board.json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(b)], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return (
    <>
      <div className="clubFields">
        <button onClick={download}>Export board JSON</button>
        <label>
          Import board · 1 MiB max
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              void read(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button
          onClick={() => {
            if (
              confirm("Clear all assessments and mock picks from this board?")
            ) {
              save({ ...b, entries: [], picks: [], order: [] });
              set([]);
              preview(undefined);
            }
          }}
        >
          Reset board
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {pending && (
        <fieldset>
          <legend>Review replacement · {pending.name}</legend>
          <p>
            {pending.revision !== d.version
              ? "Different snapshot"
              : "Same snapshot"}{" "}
            · Entries {b.entries.length} → {pending.entries.length} · Mock picks{" "}
            {b.picks.length} → {pending.picks.length} · Order{" "}
            {b.order.join(", ")} → {pending.order.join(", ")}
          </p>
          {Array.from(
            new Set([...b.entries, ...pending.entries].map((e) => e.id)),
          ).map((id) => {
            const describe = (x: Board) => {
              const i = x.entries.findIndex((e) => e.id === id),
                e = x.entries[i];
              return e
                ? [
                    i + 1,
                    e.pin ? "★" : "",
                    e.status,
                    e.priority,
                    e.due,
                    e.notes,
                  ].join(" ")
                : "Absent";
            };
            return describe(b) === describe(pending) ? null : (
              <p key={id}>
                {JSON.parse(id)[2]} · {describe(b)} → {describe(pending)}
              </p>
            );
          })}
          <p>
            Selections · {b.picks.map((k) => JSON.parse(k)[2]).join(", ")} →{" "}
            {pending.picks.map((k) => JSON.parse(k)[2]).join(", ")}
          </p>
          <button
            onClick={() => {
              save({ ...pending, name: b.name });
              preview(undefined);
              set([]);
            }}
          >
            Replace current list
          </button>
          <button onClick={() => preview(undefined)}>Cancel import</button>
        </fieldset>
      )}
      {reveal && (
        <details>
          <summary>Compare ratings · {selected.length} of 4</summary>
          <p>
            Select only goalies or only skaters. Highlighted ratings differ.
          </p>
          {players.map((p) => {
            const id = prospectKey(p),
              active = ids.includes(id);
            return (
              <button
                key={id}
                aria-pressed={active}
                disabled={
                  !active &&
                  (selected.length >= 4 ||
                    (!!selected.length &&
                      (selected[0].position === "G") !== (p.position === "G")))
                }
                onClick={() =>
                  set(
                    active
                      ? ids.filter((x) => x !== id)
                      : [...selected.map(prospectKey), id],
                  )
                }
              >
                {p.name} · {p.position} · #{p.playerId}
              </button>
            );
          })}
          {selected.length >= 2 && (
            <div style={{ overflowX: "auto" }}>
              <table>
                <caption>Shared game ratings</caption>
                <thead>
                  <tr>
                    <th>Rating</th>
                    {selected.map((p) => (
                      <th key={p.offset}>
                        <button onClick={() => open(p)}>{p.name}</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shared.map((k) => {
                    const values = selected.map((p) => p.bio.attributes[k]),
                      diff = new Set(values).size > 1;
                    return (
                      <tr key={k}>
                        <th scope="row">{k}</th>
                        {values.map((v, i) => (
                          <td key={i}>{diff ? <mark>{v}</mark> : v}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!shared.length && <p>No shared ratings available.</p>}
            </div>
          )}
        </details>
      )}
      <p>
        Favorites ·{" "}
        {b.entries
          .filter((e) => e.pin)
          .map((e) => JSON.parse(e.id)[2])
          .join(", ") || "None"}
      </p>
    </>
  );
}
