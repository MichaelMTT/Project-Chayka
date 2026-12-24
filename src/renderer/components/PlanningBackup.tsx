import { useState } from "react";
import { decode, snapshot, restore, maxBackup } from "../models/backupFormat.mjs";
import { parseBoard } from "../models/scoutModel.mjs";
import { parseDraft } from "../models/rosterModel.mjs";
import { readProposal } from "../models/commission.mjs";
const validators = {
  board: parseBoard,
  draft: parseDraft,
  proposal: readProposal,
};
type Change = { key: string; before: string | null; after: string | null };
export function PlanningBackup() {
  const [pending, show] = useState<Change[]>([]),
    [undo, keep] = useState<Change[]>([]),
    [message, tell] = useState(""),
    [selected, set] = useState<string[]>([]);
  function download() {
    try {
      const { raw, entries, skipped } = snapshot(localStorage, validators);
      if (!entries.length) {
        tell(
          "No eligible records. Skipped " +
            skipped.length +
            ". Originals retained.",
        );
        return;
      }
      if (
        !confirm(
          "Export " +
            entries.length +
            " records including personal notes and manager names? " +
            skipped.length +
            " unreadable or unsafe records will remain local.",
        )
      )
        return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([raw], { type: "application/json" }),
      );
      a.download = "planning-backup.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      tell(
        "Export requested · " +
          entries.length +
          " records · " +
          skipped.length +
          " skipped.",
      );
    } catch (e) {
      tell(String(e));
    }
  }
  async function preview(file?: File) {
    show([]);
    set([]);
    tell("");
    if (!file) return;
    try {
      if (file.size > maxBackup) throw Error("Choose a file up to 5 MiB.");
      const changes = decode(await file.text(), validators)
        .map(({ key, value }) => ({
          key,
          before: localStorage.getItem(key),
          after: value,
        }))
        .filter((r) => r.before !== r.after);
      show(changes);
      set(changes.filter((r) => r.before === null).map((r) => r.key));
      tell(
        changes.length +
          " differences. Existing records stay unchanged unless selected.",
      );
    } catch (e) {
      tell(String(e));
    }
  }
  function apply(back: boolean) {
    const changes = back
      ? undo
      : pending.filter((r) => selected.includes(r.key));
    if (
      !changes.length ||
      !confirm(
        (back ? "Undo" : "Apply") +
          " changes to " +
          changes.length +
          " local records?",
      )
    )
      return;
    try {
      const reverse = restore(localStorage, changes);
      keep(back ? [] : reverse);
      show([]);
      window.dispatchEvent(new Event("blue-watch"));
      tell("Local data updated. Reopen your franchise before further edits.");
    } catch (e) {
      tell(String(e));
    }
  }
  return (
    <details className="clubTools backup">
      <summary>Local planning backup</summary>
      <p>
        Includes named and legacy watchlists, line drafts, scouting boards, GM
        journals, alert thresholds and local commissioner histories. Excludes
        game files, media, connection settings and inbox read states. Review
        free text for private information before export.
      </p>
      <p>
        Back up first. Replace selects a whole record. Undo is available here
        until the next restore or leaving Overview. Reopen named lists
        explicitly after restoring.
      </p>
      <div className="clubFields">
        <button onClick={download}>Export planning backup</button>
        <label>
          Preview backup JSON · 5 MiB max
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              void preview(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {!!undo.length && (
          <button onClick={() => apply(true)}>Undo last restore</button>
        )}
      </div>
      <p role="status">{message}</p>
      {!!pending.length && (
        <fieldset>
          <legend>Choose changes</legend>
          {pending.map((r) => (
            <p key={r.key}>
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(r.key)}
                  onChange={(e) =>
                    set(
                      e.target.checked
                        ? [...selected, r.key]
                        : selected.filter((k) => k !== r.key),
                    )
                  }
                />{" "}
                {r.before === null ? "Add" : "Replace"} · {r.key} ·{" "}
                {r.before?.length ?? 0} → {r.after?.length} characters
              </label>
            </p>
          ))}
          <button disabled={!selected.length} onClick={() => apply(false)}>
            Restore selected
          </button>
          <button
            onClick={() => {
              show([]);
              tell("Cancelled. Local data unchanged.");
            }}
          >
            Cancel backup preview
          </button>
        </fieldset>
      )}
    </details>
  );
}
