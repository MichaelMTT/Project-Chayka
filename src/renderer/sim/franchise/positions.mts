import type { Player, Position } from "./types.mts";

export const positions = ["All", "F", "C", "LW", "RW", "W", "D", "LD", "RD", "G"] as const;
export type PositionFilter = (typeof positions)[number];
type Listed = Pick<Player, "position" | "alternate">;

export function atPosition(p: Listed, filter: PositionFilter) {
  const matches = (pos: Position) =>
    filter === "All" ||
    filter === pos ||
    (filter === "F" && (pos === "C" || pos === "LW" || pos === "RW")) ||
    (filter === "W" && (pos === "LW" || pos === "RW")) ||
    (filter === "D" && (pos === "LD" || pos === "RD"));
  return matches(p.position) || (!!p.alternate && matches(p.alternate));
}

export function listedPositions(p: Listed) {
  return p.alternate && p.alternate !== p.position ? p.position + "/" + p.alternate : p.position;
}
