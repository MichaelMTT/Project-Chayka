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

export type Lines = Record<string, string>;
export type Boards = { NHL: Lines; AHL: Lines };
export const blank = (): Boards => ({ NHL: {}, AHL: {} });
export const slots = [
  ...[1, 2, 3, 4].flatMap((i) =>
    ["LW", "C", "RW"].map((p) => "F" + i + " " + p),
  ),
  ...[1, 2, 3].flatMap((i) => ["LD", "RD"].map((p) => "D" + i + " " + p)),
  "Starter G",
  "Backup G",
  ...Array.from({ length: 8 }, (_, i) => "Scratch " + (i + 1)),
  ...[1, 2].flatMap((i) =>
    ["LW", "C", "RW", "LD", "RD"].map((p) => "PP" + i + " " + p),
  ),
  ...[1, 2].flatMap((i) =>
    ["F1", "F2", "LD", "RD"].map((p) => "PK" + i + " " + p),
  ),
  "3-on-3 F1",
  "3-on-3 F2",
  "3-on-3 D",
  "Extra attacker",
];
function fits(s: string, p: Player) {
  const role = s.split(" ")[1];
  if (s.startsWith("Scratch")) return true;
  if (s === "Extra attacker") return p.position !== "G";
  if (role === "D") return ["LD", "RD"].includes(p.position);
  if (role.startsWith("F")) return ["LW", "RW", "C"].includes(p.position);
  return p.position === role;
}
export function propose(pool: Player[], lines: Lines) {
  const next = { ...lines };
  const used = new Set(slots.slice(0, 28).map((s) => next[s]));
  const ranked = pool
    .filter((p) => !p.injury)
    .sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0));
  for (const s of slots.slice(0, 20)) {
    if (next[s]) continue;
    const p = ranked.find((p) => !used.has(keyOf(p)) && fits(s, p));
    if (p) {
      next[s] = keyOf(p);
      used.add(keyOf(p));
    }
  }
  return next;
}
export function issues(pool: Player[], lines: Lines) {
  const errors: Record<string, string> = {};
  for (const [i, s] of slots.entries()) {
    const id = lines[s],
      p = pool.find((p) => keyOf(p) === id);
    const reasons = [];
    if (!id && i < 20) reasons.push("Vacant");
    if (id && !p) reasons.push("Stale roster");
    if (p?.injury) reasons.push("Injured");
    if (p && !fits(s, p)) reasons.push("Position mismatch");
    const group =
      i < 28
        ? slots.slice(0, 28)
        : slots.slice(28).filter((t) => t.split(" ")[0] === s.split(" ")[0]);
    if (id && group.some((t) => t !== s && lines[t] === id))
      reasons.push("Duplicate");
    if (reasons.length) errors[s] = reasons.join(" · ");
  }
  return errors;
}
