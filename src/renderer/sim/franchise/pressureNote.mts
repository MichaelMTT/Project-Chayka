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
  const i = sideIndex(side);
  const notes: string[] = [];
  const decisions = trace.adjustments?.filter((row) => row.side === side) ?? [];
  const context = (row: (typeof decisions)[number]) =>
    `With ${clock(row.clock)} left in period ${row.period} (${row.score[i]}-${row.score[1 - i]})`;
  const change = decisions.find((row) => row.reverse);
  if (change?.reverse) {
    const { opponent, takeaways } = change.reverse;
    notes.push(
      `${context(change)}, your bench switched to a reverse breakout against the ${opponent} forecheck after counting ${takeaways} defensive-zone losses that period.`,
    );
  }
  const scored = decisions.find((row) => row.forecheck || row.shooting);
  if (scored) {
    const order = [
      scored.forecheck && `a ${scored.forecheck} forecheck`,
      scored.shooting && "more shots",
    ]
      .filter(Boolean)
      .join(" and ");
    const goal = scored.score[i] > scored.score[1 - i] ? "protect the lead" : "chase the game";
    notes.push(`${context(scored)}, your bench called for ${order} to ${goal}.`);
  }
  const pressure = checkerNote(setup, trace, side);
  if (pressure) notes.push(pressure);
  return notes.join(" ") || null;
}

function checkerNote(
  setup: MatchSetup,
  trace: NonNullable<MatchReport["pressureTrace"]>,
  side: Side,
) {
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
