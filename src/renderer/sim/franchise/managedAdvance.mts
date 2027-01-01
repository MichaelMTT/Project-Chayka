import { judge, worsensCap } from "./market.mts";
import { questions } from "./agenda.mts";
import { lastCall, walkAway } from "./restricted.mts";
import { advance } from "./season.mts";
import type { League } from "./types.mts";

// The interactive calendar gives the GM a last chance even on a resumed career.
// An explicit single day still lets the GM decline by inaction. Headless simulations
// don't have a person to answer and continue to use advance directly.
function due(l: League) {
  const q = questions(l).find(
    (q) =>
      q.until === l.date &&
      // Both payrolls can change while an offer is open. Keep the original
      // available for a counter, but skip its pause if it no longer fits.
      (q.kind !== "offer" ||
        !judge(l, q.deal).caps.some(({ before, after }) => worsensCap(l, before, after))) &&
      (q.kind !== "award" || (q.hearing.award?.salary ?? 0) >= walkAway(l)),
  );
  if (!q) return lastCall(l);
  const what =
    q.kind === "offer"
      ? "a trade offer"
      : q.kind === "sheet"
        ? "an offer sheet"
        : "an arbitration award";
  return (
    "Today is the last day to answer " +
    what +
    ". Review it in Inbox or simulate today to let the deadline pass."
  );
}

export async function managedAdvance(...args: Parameters<typeof advance>) {
  const [league, engine, target, progress, stopped, played] = args;
  if (target === "day") return advance(...args);
  let notice = due(league);
  if (notice) return { league, note: notice };
  const result = await advance(
    league,
    engine,
    target,
    (l) => {
      notice = due(l);
      progress?.(l);
    },
    () => !!notice || !!stopped?.(),
    played,
  );
  if (notice && !result.note.includes(notice))
    result.note = [result.note, notice].filter(Boolean).join(" ");
  return result;
}
