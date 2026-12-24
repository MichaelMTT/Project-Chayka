import { useMemo } from "react";
import type { League } from "../types";
import { reviewBoards, slots, keyOf, type Boards } from "../models/rosterModel.mjs";
export function LineReview({
  d,
  boards,
  apply,
}: {
  d: League;
  boards: Boards;
  apply?: (next: Boards) => void;
}) {
  const { flags, next } = useMemo(() => reviewBoards(d, boards), [d, boards]);
  const names = useMemo(
    () => new Map(d.players.map((p) => [keyOf(p), p.name])),
    [d],
  );
  return (
    <details aria-label="Lineup repair preview">
      <summary>Review both lineups · {flags.length} checks</summary>
      <p>
        Local repair clears ambiguous, unavailable, moved, duplicate and invalid
        assignments. Injured players may stay scratched. Empty positions are
        never filled automatically. Captain data unavailable.
      </p>
      {(["NHL", "AHL"] as const).map((club) => (
        <details key={club}>
          <summary>
            {club} · Goalies{" "}
            {slots.slice(18, 20).filter((s) => next[club][s]).length}/2 ·
            Scratches{" "}
            {slots.slice(20, 28).filter((s) => boards[club][s]).length} ·
            Special slots{" "}
            {slots.slice(28).filter((s) => boards[club][s]).length}
          </summary>
          {club === "AHL" && d.overview.affiliate == null && (
            <p>No verified affiliate.</p>
          )}
          {slots.map((s) => {
            const id = boards[club][s],
              reason = flags
                .filter((f) => f.slot === s && f.club === club)
                .map((f) => f.reason)
                .join(" · ");
            return id || reason ? (
              <p key={s}>
                <strong>{s}</strong> ·{" "}
                {id ? (names.get(id) ?? "Unavailable") : "Vacant"}{" "}
                {reason === "Vacant" ? "" : reason}{" "}
                {id && !next[club][s] ? "→ Vacancy" : ""}
              </p>
            ) : null;
          })}
        </details>
      ))}
      {apply && (
        <button onClick={() => apply(next)}>
          Apply local repair · Undo available
        </button>
      )}
    </details>
  );
}
