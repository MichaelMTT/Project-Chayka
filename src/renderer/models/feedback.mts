import type { League, Player } from "../types";
export function outcome(
  g: League["overview"]["season"]["games"][number],
  team: number | null,
) {
  if (!g.result || team == null || !g.teams.includes(team)) return "pending";
  const difference =
    (g.result.home - g.result.away) * (team === g.teams[0] ? 1 : -1);
  return difference === 0 ? "tie" : difference > 0 ? "win" : "loss";
}
export function contractGroup(
  p: Player,
  team: number,
  affiliate: number | null,
) {
  if (p.owner === team) {
    if (p.statusCode === 0 && p.term > 0) return "Signed";
    if (p.statusCode === 1) return "Unsigned rights";
    return "Unverified contract";
  }
  if (affiliate != null && p.team === affiliate) return "Affiliate only";
  return null;
}
const diagnoses: Record<number, string> = {
  7: "Upper body",
  17: "Muscle tear",
  20: "Hip pain",
  38: "Broken toe",
};
export function injuryText(i: NonNullable<Player["injury"]>) {
  return [
    diagnoses[i.kind] ?? "Unmapped injury code " + i.kind,
    i.days > 0 ? i.days + " days stored" : null,
    "Saved return date " + (i.back || "unavailable"),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function scoutView(players: Player[], reveal: boolean): Player[] {
  if (reveal) return players;
  return players
    .map((p) => ({
      ...p,
      bio: { ...p.bio, overall: null, potential: null, attributes: {} },
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.offset - b.offset);
}
