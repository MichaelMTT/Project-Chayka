import { clubOf } from "./core.mts";
import type { League, Pick } from "./types.mts";

export const openingHoldNote =
  "Opening condition unresolved. The current holder makes the selection.";

/** Picks promised in a pending offer sheet or a conditional trade. They cannot be traded again. */
export function pickLocks(l: League) {
  const reasons = new Map<string, string>();
  for (const k of l.picks) if (k.openingHold) reasons.set(k.id, openingHoldNote);
  for (const c of l.conditions) {
    reasons.set(c.pick, "Conditional trade");
    if (c.otherwise) reasons.set(c.otherwise, "Reserved for a protected pick");
  }
  for (const s of l.sheets) for (const id of s.picks) reasons.set(id, "Pending offer sheet");
  for (const m of l.draft?.made ?? []) reasons.set(m.pickId, "Already used");
  return reasons;
}
export const lockedPicks = (l: League) => new Set(pickLocks(l).keys());

export function unlockedPicks(l: League, owner: string) {
  const locks = pickLocks(l);
  return l.picks.filter((k) => k.owner === owner && !locks.has(k.id));
}

export const pickLabel = (l: League, k: Pick) =>
  `${k.year} round ${k.round}${k.original === k.owner ? "" : ` (${clubOf(l, k.original).short})`}`;
/** Read the ledger once per desk. Spent and committed picks explain their absence.
 * Old careers retain the paused current-draft trade list. */
export function draftInventory(l: League, id: string) {
  const locks = pickLocks(l);
  const years = [...new Set(l.picks.map((k) => k.year))].sort((a, b) => a - b);
  const rows = l.picks
    .filter((k) => k.owner === id || k.original === id)
    .map((k) => {
      const reason =
        k.owner !== id
          ? "Held by " + clubOf(l, k.owner).short + (k.openingHold ? ". " + openingHoldNote : "")
          : (locks.get(k.id) ??
            (!l.config.draftHorizon && l.draft && k.year === l.season + 1
              ? "Draft in progress"
              : ""));
      return { k, reason, label: pickLabel(l, k) };
    });
  return { years, rows };
}
