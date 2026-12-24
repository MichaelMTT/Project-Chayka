import { useState } from "react";
import type { Tools } from "./ScoutBoard";
import { pick, undoPick } from "../models/scoutModel.mjs";
export function MockDraft({ b, index, save, open, reveal }: Tools) {
  const [order, set] = useState(""),
    [choice, choose] = useState("");
  const taken = new Set(b.picks),
    available = Array.from(index).filter(([key, p]) => p && !taken.has(key));
  const next = b.order[b.picks.length];
  function select(id: string) {
    save(pick(b, id, index));
    choose("");
  }
  return (
    <details>
      <summary>
        Local mock draft · {b.picks.length} / {b.order.length}
      </summary>
      <p>
        Practice only. Supply one team per pick. Real ownership, traded picks,
        lottery results and scouting accuracy unavailable. Reveal ratings to use
        Best available, which uses highest saved overall. Picks advance
        automatically and save with this list.
      </p>
      {!b.order.length ? (
        <div className="clubFields">
          <label>
            Pick order · comma separated
            <input value={order} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            disabled={!order.trim()}
            onClick={() =>
              save({
                ...b,
                order: order
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
              })
            }
          >
            Start practice
          </button>
        </div>
      ) : (
        <>
          <p role="status">
            {next
              ? "Next pick " + (b.picks.length + 1) + " · " + next
              : "Practice complete"}
          </p>
          <div className="clubFields">
            <label>
              Unselected prospects · {available.length}
              <select value={choice} onChange={(e) => choose(e.target.value)}>
                <option value="">Choose prospect</option>
                {available.map(([key, p]) => (
                  <option key={key} value={key}>
                    {p!.name} · {p!.position}
                    {reveal && " · " + (p!.bio.overall ?? "—")} · #{p!.playerId}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={!next || !available.some(([id]) => id === choice)}
              onClick={() => select(choice)}
            >
              Make pick
            </button>
            <button
              disabled={
                !next ||
                !available.length ||
                available[0]?.[1]?.bio.overall == null
              }
              onClick={() => select(available[0][0])}
            >
              Pick best available
            </button>
            <button
              disabled={!b.picks.length}
              onClick={() => save(undoPick(b))}
            >
              Undo pick
            </button>
            <button
              onClick={() => {
                if (confirm("Clear practice picks and order?"))
                  save({ ...b, picks: [], order: [] });
              }}
            >
              Reset practice
            </button>
          </div>
          <ol>
            {b.order.map((team, i) => {
              const key = b.picks[i],
                p = index.get(key);
              return (
                <li key={i}>
                  {team} ·{" "}
                  {p ? (
                    <button onClick={() => open(p)}>{p.name}</button>
                  ) : key ? (
                    "Unavailable · " + JSON.parse(key)[2]
                  ) : (
                    "Pending"
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </details>
  );
}
