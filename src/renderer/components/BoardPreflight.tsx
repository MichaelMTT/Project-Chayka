import { useState } from "react";
import { validate } from "../models/boardCheck.mjs";
export function BoardPreflight({
  version,
  raw,
  label,
}: {
  version: string;
  raw: string;
  label: string;
}) {
  // Remount on every changed input so an older request cannot populate the new board.
  return (
    <Check
      key={JSON.stringify([version, raw])}
      version={version}
      raw={raw}
      label={label}
    />
  );
}
function Check({
  version,
  raw,
  label,
}: {
  version: string;
  raw: string;
  label: string;
}) {
  const [busy, wait] = useState(false),
    [issues, show] = useState<Record<"NHL" | "AHL", string[]>>(),
    [error, tell] = useState("");
  async function run() {
    wait(true);
    tell("");
    show(undefined);
    try {
      show(await validate(version, raw, window.ice.lineupReview));
    } catch (e) {
      tell(
        e instanceof Error
          ? e.message
          : "Lineup check failed. Reload the franchise.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section aria-label={label} aria-busy={busy}>
      <button disabled={busy} onClick={run}>
        {busy ? "Checking both clubs…" : label}
      </button>
      {error && <p role="alert">{error}</p>}
      {issues && (
        <>
          <p role="status">
            Read-only snapshot check · {issues.NHL.length + issues.AHL.length}{" "}
            issues. No deployment or waiver clearance.
          </p>
          {(["NHL", "AHL"] as const).map((club) => (
            <details key={club} open={issues[club].length > 0}>
              <summary>
                {club} · {issues[club].length || "No issues detected"}
              </summary>
              <ul>
                {issues[club].map((reason, i) => (
                  <li key={i}>{reason}</li>
                ))}
              </ul>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
