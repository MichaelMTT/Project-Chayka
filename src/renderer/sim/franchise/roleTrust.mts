import type { MatchReport } from "../engine/contract.mts";
import type { League, Player, Game } from "./types.mts";
import { ageOf, clamp, daysBetween } from "./core.mts";

// Non-overlapping five-appearance windows. Keep only this stint's latest comparison.
export type UsageTrust = {
  club: string;
  date: string;
  n: number;
  seconds: number;
  last?: number;
  review?: { date: string; before: number; after: number; patience: number };
};
function usable(m: UsageTrust | undefined, club: string, date: string) {
  return (
    !!m &&
    m.club === club &&
    m.date <= date &&
    daysBetween(m.date, date) <= 60 &&
    Number.isInteger(m.n) &&
    m.n >= 0 &&
    m.n < 5 &&
    Number.isFinite(m.seconds) &&
    m.seconds >= 0
  );
}
function remaining(r: UsageTrust["review"], date: string) {
  if (!r || r.date > date || !Number.isFinite(r.patience)) return 0;
  const elapsed = daysBetween(r.date, date);
  if (!Number.isFinite(elapsed) || elapsed < 0) return 0;
  return clamp(r.patience, -3, 3) * clamp((90 - elapsed) / 60, 0, 1);
}

export function watchUsageTrust(l: League, game: Game, r: MatchReport) {
  if (l.level || game.series || l.phase !== "Regular season" || game.date !== l.date) return;
  for (const [id, line] of Object.entries(r.final.players)) {
    const p = l.players[id];
    if (
      !p ||
      p.real ||
      p.estimatedBirth ||
      p.position === "G" ||
      p.status !== "club" ||
      !p.contract ||
      !p.clubId ||
      (p.clubId !== game.home && p.clubId !== game.away) ||
      p.injury ||
      p.suspension ||
      r.injuries.some((i) => i.player === id) ||
      r.suspensions?.some((i) => i.player === id) ||
      !Number.isFinite(line.toi) ||
      line.toi <= 0
    )
      continue;
    if (p.usageTrust && p.usageTrust.date >= l.date) continue;
    const m: UsageTrust = usable(p.usageTrust, p.clubId, l.date)
      ? { ...p.usageTrust! }
      : { club: p.clubId, date: l.date, n: 0, seconds: 0 };
    p.usageTrust = m;
    m.date = l.date;
    m.seconds += line.toi;
    if (++m.n < 5) continue;
    const before = m.last,
      after = Math.round(m.seconds / 5);
    m.last = after;
    m.n = 0;
    m.seconds = 0;
    if (!before || !Number.isFinite(before) || before <= 0) continue;
    const experience = p.career.reduce(
      (n, row) => n + (row.playoffs ? 0 : (row.gp ?? 0)),
      l.stats[id]?.gp ?? 0,
    );
    const speed =
      0.55 + 0.25 * clamp((28 - ageOf(l, p)) / 8, 0, 1) + 0.2 * clamp(1 - experience / 246, 0, 1);
    // Sustained deployment rebuilds patience gradually. Small shifts and extra
    // minutes do not buy a morale bonus. A cut needs both 3 minutes and 20%.
    const cut = before - after >= Math.max(180, before * 0.2);
    const change = cut ? -1.5 : after >= before * 0.9 ? 0.5 : 0;
    m.review = {
      date: l.date,
      before,
      after,
      patience: clamp(remaining(m.review, l.date) * 0.8 + speed * change, -3, 3),
    };
  }
}

// One bounded change to an existing complaint, never a new source of morale.
export function roleAdjustment(l: League, p: Player) {
  const m = p.usageTrust;
  if (
    p.real ||
    p.estimatedBirth ||
    p.position === "G" ||
    p.status !== "club" ||
    !p.clubId ||
    !p.contract ||
    !usable(m, p.clubId, l.date)
  )
    return 0;
  return Math.round(remaining(m?.review, l.date));
}
export function roleObservation(l: League, p: Player) {
  const m = p.usageTrust,
    r = m?.review;
  if (
    !r ||
    p.clubId !== l.user ||
    !usable(m, l.user, l.date) ||
    !Number.isFinite(r.before) ||
    !Number.isFinite(r.after) ||
    !remaining(r, l.date)
  )
    return;
  const effect = roleAdjustment(l, p);
  if (!effect) return;
  return {
    date: r.date,
    before: Math.round(r.before / 60),
    after: Math.round(r.after / 60),
    label: effect < 0 ? "Wearing thin" : "Settled",
  };
}
