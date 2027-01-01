import { daysBetween } from "./core.mts";
import type { Player } from "./types.mts";

// One primary competition per player per day. Tournament games are separate.
export function appearance(
  p: Player,
  season: number,
  date: string,
  competition: string,
  club: string,
) {
  const day = daysBetween(season + "-07-01", date);
  const list = (p.appearances ??= []),
    last = list.at(-1);
  if (last && (last[0] > season || (last[0] === season && last[3].at(-1)! >= day))) return;
  if (last && last[0] === season && last[1] === competition && last[2] === club) last[3].push(day);
  else list.push([season, competition, club, [day]]);
}
export function validAppearances(value: unknown, season: number, date: string) {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  let last = -Infinity;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 4) return false;
    const [y, c, t, days] = row;
    if (
      !Number.isInteger(y) ||
      y < 1000 ||
      y > season ||
      typeof c !== "string" ||
      !c ||
      typeof t !== "string" ||
      !t ||
      !Array.isArray(days) ||
      !days.length
    )
      return false;
    const limit = Math.min(
      daysBetween(y + "-07-01", date),
      daysBetween(y + "-07-01", y + 1 + "-06-30"),
    );
    for (const d of days) {
      if (!Number.isInteger(d) || d < 0 || d > limit || y * 400 + d <= last) return false;
      last = y * 400 + d;
    }
  }
  return true;
}
