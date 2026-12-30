import { useId } from "react";
import { ArrowDownToLine } from "lucide-react";
import { cannotMoveDown } from "../franchise/clauses.mts";
import { healthy, onWaivers } from "../franchise/core.mts";
import { needsWaivers, sendDown } from "../franchise/market.mts";
import type { League, Player } from "../franchise/types.mts";
import { Sure } from "./Sure";
import { act, useFranchise } from "./store";

/** `compact` is for a row: an icon with its words in the title and for a screen reader */
export function SendDown({ l, p, compact }: { l: League; p: Player; compact?: boolean }) {
  const reasonId = useId();
  const label = compact ? (
    <>
      <ArrowDownToLine aria-hidden="true" size={17} />
      <span className="sr-only">Assign to AHL</span>
    </>
  ) : (
    "Assign to AHL"
  );
  if (onWaivers(l, p)) {
    return <span className="fx-muted">On waivers</span>;
  }
  const reason = !healthy(l, p) ? "Injured" : cannotMoveDown(l, p) ? "No-movement clause" : null;
  if (reason) {
    return (
      <span>
        <button
          disabled
          aria-describedby={reasonId}
          title={compact ? `Assign to AHL: ${reason}` : undefined}
        >
          {label}
        </button>{" "}
        <span id={reasonId} className={compact ? "sr-only" : "fx-muted"}>
          {reason}
        </span>
      </span>
    );
  }
  const waivers = needsWaivers(l, p);
  return (
    <Sure
      when={waivers}
      title={(compact ? "Assign to AHL. " : "") + (waivers ? "Waivers required" : "Waiver-exempt")}
      ask={`${p.name} must clear waivers before joining the AHL affiliate. Another team may claim them.`}
      yes="Place on waivers"
      run={() => {
        // Ignore a second activation or a click from a view of an older career state.
        if (useFranchise.getState().league !== l) return;
        act(
          (current) => sendDown(current, p.id),
          waivers
            ? `${p.name} is on waivers. AHL assignment is pending clearance.`
            : `${p.name} assigned to the AHL.`,
        );
      }}
    >
      {label}
    </Sure>
  );
}
