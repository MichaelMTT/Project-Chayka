import { medical, type Medical } from "./medical.mts";
import type { League, Player } from "./types.mts";

type Bench = "club" | "minors";
const sameReport = (report: Medical, watch: NonNullable<Player["recoveryWatch"]>) =>
  report.checked === watch.checked &&
  report.main.window[0] === watch.window[0] &&
  report.main.window[1] === watch.window[1];

/** Follows the player's medical reports, including after an assignment within the same club. */
export function recoveryStatus(l: League, p: Player) {
  if (
    p.clubId !== l.user ||
    p.recoveryWatch?.clubId !== l.user ||
    (p.status !== "club" && p.status !== "minors")
  )
    return null;
  const report = medical(l, p);
  if (!report) return "recovered";
  return sameReport(report, p.recoveryWatch) ? "following" : "updated";
}

/** Changes the follow-up only. Injury, clearance and lineup eligibility are managed elsewhere. */
export function setRecoveryWatch(
  l: League,
  playerId: string,
  bench: Bench,
  follow: boolean,
): League {
  const p = l.players[playerId];
  if (!p || p.clubId !== l.user || p.status !== bench)
    throw Error("This player is no longer on this bench.");
  const report = follow ? medical(l, p) : null;
  if (follow && !report) throw Error("This player no longer has an active medical report.");
  const { recoveryWatch, ...player } = p;
  if (report && recoveryWatch?.clubId === l.user && sameReport(report, recoveryWatch)) return l;
  if (!follow && recoveryWatch?.clubId !== l.user) return l;
  return {
    ...l,
    players: {
      ...l.players,
      [playerId]: report
        ? {
            ...player,
            recoveryWatch: { clubId: l.user, checked: report.checked, window: report.main.window },
          }
        : player,
    },
  };
}
