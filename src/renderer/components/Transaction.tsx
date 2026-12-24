import { useState } from "react";
import type { League } from "../types";
import { SaveActions, submitEdit, type Choice } from "./SaveActions";

type Review = {
  ticket: string;
  changes: { player?: string; label: string; before: string | number; after: string | number }[];
  notices?: string[];
  payroll: number;
};
export const editing = () => sessionStorage.getItem("blue-edit-mode") === "on";

/** Review one transaction against the save, then write it. */
export function Transaction({ d, target, request, label, naming }: {
  d: League;
  target: { offset: number; playerId: number };
  request: object;
  label: string;
  naming?: (label: string) => string;
}) {
  const [review, show] = useState<Review>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [done, finish] = useState<{ folder: string }>();
  async function run(action: "preview" | Choice) {
    wait(true);
    fail("");
    finish(undefined);
    try {
      const result = await submitEdit(action, {
        version: d.version, offset: target.offset, playerId: target.playerId, values: {}, ...request, ticket: review?.ticket,
      });
      if (action === "preview") show(result as Review);
      else {
        show(undefined);
        finish(result as { folder: string });
      }
    } catch (e) {
      show(undefined);
      fail(String(e).replace(/^Error: (Error invoking remote method '\w+': )?(Error: )?/, ""));
    } finally {
      wait(false);
    }
  }
  if (!editing())
    return <p className="notice">Turn on Edit mode in Settings to write this to your save.</p>;
  return (
    <div className="transaction" aria-busy={busy}>
      {!review && <button className="primary" disabled={busy} onClick={() => run("preview")}>{busy ? "Checking the save…" : label}</button>}
      {review && <>
        <h3>Review changes</h3>
        <ul>{review.changes.map((c, i) => <li key={i}>
          <strong>{c.player ?? (naming ? naming(c.label) : c.label)}</strong>
          <span>{c.player ? c.label + ": " : ""}{c.before} to <b>{c.after}</b></span>
        </li>)}</ul>
        {review.notices?.map((n) => <p key={n}>{n}</p>)}
        <SaveActions d={d} busy={busy} save={run} cancel={() => show(undefined)} />
      </>}
      {error && <p role="alert">{error}</p>}
      {done && <p role="status">Exported a separate copy to {done.folder}. Your slot is unchanged.</p>}
    </div>
  );
}
