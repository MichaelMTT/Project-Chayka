import { BoardPreflight } from "./BoardPreflight";
import { currentDraft } from "./boardCheck.mjs";
import { LineReview } from "./LineReview";
import { DraftShelf } from "./DraftShelf";
import { useMemo, useState } from "react";
import type { League } from "./main";
import {
  sessionBoards,
  keyOf,
  depth,
  slots,
  blank,
  issues,
  propose,
  type Boards,
  type Lines,
} from "./rosterModel.mjs";
export function LineBoards({ d }: { d: League }) {
  const [club, setClub] = useState<keyof Boards>("NHL");
  const [history, set] = useState<Boards[]>([sessionBoards.get(d) ?? blank()]);
  const [swap, select] = useState("");
  const current = history[history.length - 1],
    lines = current[club];
  const pool = useMemo(
    () =>
      depth(d)
        .filter((r) => r.group.startsWith(club))
        .map((r) => r.p)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [d, club],
  );
  const warnings = issues(pool, lines);
  function apply(next: Boards) {
    set([...history.slice(-39), next]);
    select("");
    sessionBoards.set(d, next);
  }
  function update(next: Lines) {
    apply({ ...current, [club]: next });
  }
  function assign(slot: string, id: string) {
    const next = { ...lines };
    if (id) next[slot] = id;
    else delete next[slot];
    update(next);
  }
  function exchange(slot: string) {
    if (!swap) {
      select(slot);
      return;
    }
    if (swap === slot) {
      select("");
      return;
    }
    const next = { ...lines, [slot]: lines[swap], [swap]: lines[slot] };
    if (!next[slot]) delete next[slot];
    if (!next[swap]) delete next[swap];
    update(next);
  }
  return (
    <details className="clubTools">
      <summary>Line boards · Local only</summary>
      <p>
        Uses saved club assignments. Separate from roster moves and native line
        edits. Best lines fills open even-strength slots by overall and exact
        position, skipping injured or assigned players. Special units are
        optional local proposals.
      </p>
      <BoardPreflight
        version={d.version}
        raw={currentDraft(d, current)}
        label="Check current boards against save"
      />
      <LineReview d={d} boards={current} apply={apply} />
      <DraftShelf d={d} current={current} apply={apply} />
      <div className="clubFields">
        {(["NHL", "AHL"] as const).map((c) => (
          <button
            key={c}
            aria-pressed={club === c}
            onClick={() => {
              setClub(c);
              select("");
            }}
          >
            {c}
          </button>
        ))}
        <button
          onClick={() => update(propose(pool, lines))}
          disabled={!pool.length}
        >
          Best lines · Fill gaps
        </button>
        <button
          disabled={history.length < 2}
          onClick={() => {
            select("");
            set(history.slice(0, -1));
            sessionBoards.set(d, history[history.length - 2]);
          }}
        >
          Undo
        </button>
        <button
          onClick={() => {
            if (confirm("Clear all " + club + " slots?")) update({});
          }}
        >
          Reset {club}
        </button>
      </div>
      <p role="status">
        {club} · {pool.length} eligible · {Object.keys(warnings).length} slots
        need attention{" "}
        {swap &&
          " · Swap " + swap + " with another slot or select it again to cancel"}
      </p>
      {!pool.length && <p>No confirmed players for this club.</p>}
      {[
        [0, 12],
        [12, 20],
        [20, 28],
        [28, 38],
        [38, 46],
        [46, 50],
      ].map(([from, to], index) => (
        <details key={from} open={index === 0}>
          <summary>
            {
              [
                "Forwards",
                "Pairs and goalies",
                "Scratches",
                "Power play",
                "Penalty kill",
                "3-on-3 and extra attacker",
              ][index]
            }{" "}
            · {slots.slice(from, to).filter((s) => lines[s]).length}/{to - from}
          </summary>
          {slots.slice(from, to).map((s) => (
            <div key={s} className="clubFields">
              <label>
                {s}
                <select
                  aria-label={club + " " + s}
                  value={lines[s] || ""}
                  onChange={(e) => assign(s, e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {lines[s] && !pool.some((p) => keyOf(p) === lines[s]) && (
                    <option value={lines[s]}>Unavailable</option>
                  )}
                  {pool.map((p) => (
                    <option key={p.offset} value={keyOf(p)}>
                      {p.position} · {p.name} · {p.bio.overall ?? "—"} · #
                      {p.playerId || p.offset}
                      {p.injury ? " · Injured" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button
                aria-label={"Swap " + s}
                aria-pressed={swap === s}
                onClick={() => exchange(s)}
              >
                {swap === s ? "Cancel swap" : "Swap"}
              </button>
              <button
                aria-label={"Clear " + s}
                disabled={!lines[s]}
                onClick={() => assign(s, "")}
              >
                Clear
              </button>
              <span>{warnings[s]}</span>
            </div>
          ))}
        </details>
      ))}
    </details>
  );
}
