import { daysBetween } from "./core.mts";
import type { Player, AppearanceTotals } from "./types.mts";

// One primary competition per player per day. Tournament games are separate.
export function appearance(
  p: Player,
  season: number,
  date: string,
  competition: string,
  club: string,
  box: AppearanceTotals,
) {
  const day = daysBetween(season + "-07-01", date);
  const list = (p.appearances ??= []),
    last = list.at(-1);
  if (last && (last[0] > season || (last[0] === season && last[3].at(-1)! >= day))) return;
  // Older date-only rows have no scoring evidence. Start a fresh stint rather
  // than silently counting earlier appearances as scoreless.
  if (
    last &&
    last[0] === season &&
    last[1] === competition &&
    last[2] === club &&
    last[4] &&
    last[4].length === box.length
  ) {
    last[3].push(day);
    for (let i = 0; i < box.length; i++) last[4][i] += box[i];
  } else list.push([season, competition, club, [day], box]);
}
export function validAppearances(value: unknown, season: number, date: string) {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  let last = -Infinity;
  for (const row of value) {
    if (!Array.isArray(row) || (row.length !== 4 && row.length !== 5)) return false;
    const [y, c, t, days, totals] = row;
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
    if (
      row.length === 5 &&
      (!Array.isArray(totals) ||
        ![2, 5].includes(totals.length) ||
        totals.some((n) => !Number.isSafeInteger(n) || n < 0) ||
        (totals.length === 5 && (totals[3] > totals[2] || totals[4] > days.length)))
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

// This club's recorded games only. A return contributes to the same club's
// season line, while each stay remains separate on the profile.
export function recordedLine(
  p: Player | undefined,
  season: number,
  competition: string,
  club: string,
  team: string,
) {
  if (!p) return;
  const line: import("./types.mts").WorldLine = { team, season, gp: 0, g: 0, a: 0 };
  for (const [y, c, t, days, box] of p.appearances ?? []) {
    if (y !== season || c !== competition || t !== club || !box) continue;
    line.gp += days.length;
    line.g += box[0];
    line.a += box[1];
    if (box.length === 5) {
      line.sa = (line.sa ?? 0) + box[2];
      line.ga = (line.ga ?? 0) + box[3];
      line.w = (line.w ?? 0) + box[4];
    }
  }
  return line.gp ? line : undefined;
}
