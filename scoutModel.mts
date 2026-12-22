import type { Player, League } from "./main";
export const years = (rows: Player[]) =>
  [
    ...new Set(
      rows
        .map((p) => p.prospectYear)
        .filter(
          (y): y is number =>
            y != null && Number.isInteger(y) && y >= 1900 && y <= 9999,
        ),
    ),
  ].sort((a, b) => a - b);
export const pool = (rows: Player[], year: number) =>
  rows
    .filter((p) => p.prospectYear === year)
    .sort(
      (a, b) =>
        (b.bio.overall ?? -1) - (a.bio.overall ?? -1) ||
        a.name.localeCompare(b.name),
    );
export function ageOn(p: Player, now: string | null) {
  const b = p.bio.birth;
  return !now || !b || b > now
    ? null
    : Number(now.slice(0, 4)) -
        Number(b.slice(0, 4)) -
        Number(now.slice(5) < b.slice(5));
}
