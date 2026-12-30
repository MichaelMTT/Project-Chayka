import { sideIndex, type MatchSetup, type MatchReport, type Side } from "../engine/contract.mts";
import { clock } from "./records.mts";

// Use the finished match and its own roster. The pregame setup alone cannot
// establish which order was active or whether a second checker was sent.
export function pressureNote(
  setup: MatchSetup,
  report: MatchReport | null,
  side: Side,
): string | null {
  const trace = report?.pressureTrace;
  if (report?.matchId !== setup.matchId || trace?.version !== 1) return null;
  const a = trace.assignments.find((row) => row.side === side);
  if (!a || a.reason !== "trailing-late" || a.period !== 3) return null;
  const i = sideIndex(side),
    ours = a.score[i],
    theirs = a.score[1 - i];
  const checker = setup.teams[i].players.find((p) => p.id === a.checker)?.name;
  const carrier = setup.teams[1 - i].players.find((p) => p.id === a.carrier)?.name;
  if (!checker || !carrier || ours >= theirs || !Number.isFinite(a.clock) || a.clock < 0)
    return null;
  const order =
    a.requested === a.system
      ? `Your forecheck order was ${a.requested}.`
      : `You requested ${a.requested}. The bench was using ${a.system}.`;
  return `Down ${ours}-${theirs} with ${clock(a.clock)} left in the third, your bench sent ${checker} as a second checker on ${carrier} at five on five. ${order}`;
}
