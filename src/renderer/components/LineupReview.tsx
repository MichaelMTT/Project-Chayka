import { useState } from "react";
import type { League } from "../types";

type Review = Awaited<ReturnType<typeof window.ice.lineupReview>>;

export function LineupReview({ d }: { d: League }) {
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function check(file: File) {
    setReview(undefined);
    setError("");
    setBusy(true);
    try {
      if (file.size > 65536) throw Error("Choose a draft up to 64 KiB.");
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      setReview(await window.ice.lineupReview(d.version, raw));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="guide">
      <h2>Lineup check</h2>
      <p>
        In Roster → Line boards → Named drafts and JSON, export the current
        plan. Choose that file here to compare both boards with {d.slot}. This
        check leaves your save and plans unchanged.
      </p>
      <label>
        Check a line plan
        <input
          aria-label="Check a line plan"
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void check(file);
          }}
        />
      </label>
      {busy && <p role="status">Checking both clubs…</p>}
      {error && <p role="alert">{error}</p>}
      {review && (
        <>
          <h3>
            {review.career} / {review.name}
          </h3>
          <p>
            Checks include signed roster membership, position, injuries,
            duplicate assignments, scratches and special units. A clear board
            still needs in-game confirmation.
          </p>
          <div className="sheet">
            <table>
              <thead>
                <tr>
                  <th>Board</th>
                  <th>Issues</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {(["NHL", "AHL"] as const).map((club) => {
                  const rows = review.issues[club];
                  return (
                    <tr key={club}>
                      <td>{club}</td>
                      <td>{rows.length}</td>
                      <td>
                        {rows.length ? (
                          <ul>
                            {rows.map((text, i) => (
                              <li key={i}>{text}</li>
                            ))}
                          </ul>
                        ) : (
                          "No issues found"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
