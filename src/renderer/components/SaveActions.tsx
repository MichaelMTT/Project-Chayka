import { useEffect, useState } from "react";
import type { League } from "../types";

export type Choice = "export" | "overwrite";
export async function submitEdit(action: string, payload: unknown) {
  const result = await window.ice.edit(action, payload);
  if (action === "overwrite") {
    const saved = result as { league: League; backup: string };
    window.dispatchEvent(
      new CustomEvent("blue-overwritten", { detail: saved }),
    );
  }
  return result;
}
export function SaveActions({
  d,
  busy,
  save,
  cancel,
}: {
  d: League;
  busy: boolean;
  save: (action: Choice) => void;
  cancel: () => void;
}) {
  const [phase, report] = useState("");
  useEffect(() => {
    if (!busy) {
      report("");
      return;
    }
    let mounted = true;
    const timer = setInterval(
      () =>
        window.ice
          .slot("availability", d.version)
          .then((r) => {
            if (mounted) report(r.writePhase || "");
          })
          .catch(() => {}),
      1000,
    );
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [busy, d.version]);
  const [available, set] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    window.ice
      .slot("availability", d.version)
      .then((r) => {
        if (alive) set(r.active);
      })
      .catch(() => {
        if (alive) set(false);
      });
    return () => {
      alive = false;
    };
  }, [d.version, d.slot]);
  return (
    <div className="saveActions">
      <p>
        {available === null
          ? "Checking save location…"
          : available
            ? "Overwrite backs up " +
              d.slot +
              " and saves these changes there. Close Faceoff first. Export keeps the original unchanged."
            : "Overwrite requires an active manual slot in the configured save folder. Export creates a separate copy."}
      </p>
      {busy && phase && <strong role="status">{phase}</strong>}
      <div className="tools">
        <button
          type="button"
          className={available ? "primary" : ""}
          disabled={busy || !available}
          onClick={() => save("overwrite")}
        >
          Overwrite
        </button>
        <button type="button" disabled={busy} onClick={() => save("export")}>
          Export
        </button>
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
