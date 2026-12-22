import type { League, Player } from "./main";
// Same tuple as watchlist v2. Offsets can move between snapshots.
export const keyOf = (p: Player) =>
  JSON.stringify([p.playerId, p.bio.birth, p.playerId > 0 ? null : p.name]);
export const groups = [
  "NHL skaters",
  "NHL goalies",
  "AHL skaters",
  "AHL goalies",
  "Unsigned rights",
  "Unresolved",
];
export function depth(d: League, id = d.controlledTeam) {
  if (id === null) return [];
  const affiliate = id === d.controlledTeam ? d.overview.affiliate : null;
  const counts = new Map<string, number>();
  for (const p of d.players) {
    const k = keyOf(p);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return d.players
    .filter(
      (p) =>
        p.owner === id ||
        p.team === id ||
        (affiliate != null && p.team === affiliate),
    )
    .map((p) => {
      const unique = counts.get(keyOf(p)) === 1;
      const signed =
        unique && p.owner === id && p.statusCode === 0 && p.term > 0;
      const club =
        p.team === id
          ? "NHL"
          : affiliate != null && p.team === affiliate
            ? "AHL"
            : "";
      const group =
        !unique || p.owner !== id
          ? "Unresolved"
          : p.statusCode === 1
            ? "Unsigned rights"
            : signed && club
              ? club + (p.position === "G" ? " goalies" : " skaters")
              : "Unresolved";
      return { p, group, signed, unique };
    });
}
