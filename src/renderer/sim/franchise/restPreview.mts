import { clubOf } from "./core.mts";
import { repairLines, lineProblems } from "./lines.mts";
import { medical, talk } from "./medical.mts";
import type { League } from "./types.mts";

type Cover = {
  unit: "forwards" | "defence" | "powerPlay" | "penaltyKill" | "extra";
  row: number;
  slot: number;
  playerId: string;
};

/** Today's rest option on the controlled bench. Pass viewOf(l) for the affiliate.
 * A staff report is not permission to dress a player. Only show actual occupants
 * of saved slots or locks. Best Lines alone gives no evidence of a displaced slot.
 * Goalie order can change at puck drop, so report the pair without naming a starter. */
export function restPreview(l: League, id: string) {
  const p = l.players[id];
  if (!p || p.clubId !== l.user || p.status !== "club") return null;
  const report = medical(l, p);
  if (!report) return null;
  const club = clubOf(l, l.user);
  const { lines } = repairLines(l, club);
  const problems = lines
    ? lineProblems(l, l.user, lines)
    : ["The club cannot dress a full lineup. Review the roster."];
  const cover: Cover[] = [];
  if (lines && !problems.length) {
    for (const unit of ["forwards", "defence", "powerPlay", "penaltyKill"] as const) {
      club.lines?.[unit].forEach((group, row) =>
        group.forEach((who, slot) => {
          if (who === id) cover.push({ unit, row, slot, playerId: lines[unit][row][slot] });
        }),
      );
    }
    club.lines?.extra?.forEach((who, slot) => {
      if (who === id && lines.extra)
        cover.push({ unit: "extra", row: 0, slot, playerId: lines.extra[slot] });
    });
    if (!club.lines) {
      const lock = club.lineLocks?.find((s) => s.playerId === id);
      if (lock) {
        const { unit, row, slot } = lock;
        cover.push({ unit, row, slot, playerId: lines[unit][row][slot] });
      }
    }
  }
  return {
    report,
    conversation: talk(p, report),
    problems,
    cover,
    goalies: p.position === "G" && lines && !problems.length ? [...lines.goalies] : [],
  };
}
