import type { Club, League, Season } from "./types.mts";

type Plan = Club["plan"];
type Review = { plan: Plan; reason: string };

/** Compare point rates over a complete schedule. A gap smaller than two wins
 * is too small to distinguish a short-season club from the middle of the pack. */
function finish(s: Season | undefined, id: string): Review | null {
  if (!s) return null;
  if (s.champion === id || s.runnerUp === id)
    return { plan: "Contending", reason: "Reached the final." };
  const rows = s.standings;
  const own = rows.find((row) => row.clubId === id);
  if (!own || rows.some((row) => row.gp <= 0 || !Number.isFinite(row.pts / row.gp))) return null;
  const rates = rows.map((row) => row.pts / row.gp).sort((a, b) => b - a);
  const middle =
    (rates[Math.floor((rates.length - 1) / 2)] + rates[Math.floor(rates.length / 2)]) / 2;
  const rate = own.pts / own.gp;
  const gap = Math.max(4 / own.gp, 0.1);
  // Use the midpoint of a tied group rather than breaking ties on club order.
  const place =
    (rates.filter((r) => r > rate).length + rates.filter((r) => r >= rate).length) /
    (2 * rates.length);
  if (place <= 0.3 && rate - middle >= gap)
    return {
      plan: "Contending",
      reason: "Finished near the top and well above the league median.",
    };
  if (place >= 0.75 && middle - rate >= gap)
    return {
      plan: "Rebuilding",
      reason: "Finished in the bottom quarter and well below the league median.",
    };
  return {
    plan: "Building",
    reason: "The regular season did not establish a clear top or bottom finish.",
  };
}

/** Recompute from completed seasons only. A previous finalist that falls to the
 * bottom (or the reverse) retools first, unless it actually reached this final. */
export function directionReview(l: League, id: string): Review | null {
  if (!l.config.nhlRules || !l.config.clubIdentity || id === l.user) return null;
  const [last, prior] = l.history;
  const now = finish(last, id);
  if (!now || now.plan === "Building" || last.champion === id || last.runnerUp === id) return now;
  const before = prior && prior.year === last.year - 1 ? finish(prior, id) : null;
  if (before && before.plan !== "Building" && before.plan !== now.plan)
    return {
      plan: "Building",
      reason: "Opposite finishes in consecutive seasons call for a retool.",
    };
  return now;
}

export function reviewClubs(l: League) {
  for (const c of l.clubs) {
    const review = directionReview(l, c.id);
    if (review) c.plan = review.plan;
  }
}
