import type { MatchReport } from "../engine/contract.mts";

// The winner's goal beyond the losing total. In a shootout count only
// successful attempts, never the extra point shown on the scoreboard.
export function decisionGoal(report: MatchReport) {
  const [home, away] = report.score;
  if (home === away) return;
  const winner = home > away ? "home" : "away";
  const shootout = report.finish === "SO";
  const goals = report.events.filter((e) =>
    shootout ? e.type === "shootout" && e.outcome === "goal" : e.type === "goal",
  );
  let left = shootout
    ? goals.filter((e) => e.side && e.side !== winner).length
    : Math.min(home, away);
  const index = goals.findIndex((e) => e.side === winner && left-- === 0);
  if (index < 0) return;
  return { index, event: goals[index], shootout };
}
