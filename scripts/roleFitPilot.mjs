/**
 * Offline concept only. Input is already authorized, viewer-visible evidence,
 * never a player object, stored traits or an imported placeholder. No skill
 * inference from archetypes. These provisional weights are for comparison,
 * not engine ratings, role assignment, familiarity or overall adjustments.
 */
const sections = {
  Offense: { shooting: 1, passing: 1, puck: 1 },
  Defense: { defence: 1 },
  Physicals: { skating: 1, physical: 1 },
  // Only if both observations carry a supported range. Never manufacture a
  // number from an interview quote, captaincy, a mentor or a personality flag.
  Intangibles: { leadership: 1, learning: 1 },
};
const allowed = new Set([
  ...Object.values(sections).flatMap(Object.keys),
  "faceoffs",
  "goaltending",
]);

function day(date) {
  if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date)) return null;
  const ms = Date.parse(date);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(date) ? ms / 86400000 : null;
}

// Never reweight around missing evidence. Round bounds outward.
function weighted(seen, weights) {
  let low = 0,
    high = 0,
    total = 0;
  for (const [skill, w] of Object.entries(weights)) {
    const range = seen.get(skill);
    if (!range) return null;
    low += w * range.low;
    high += w * range.high;
    total += w;
  }
  return { low: Math.floor(low / total), high: Math.ceil(high / total) };
}

export function viewerFit(position, observations, asOf) {
  const now = day(asOf);
  if (
    now === null ||
    !["C", "LW", "RW", "LD", "RD", "G"].includes(position) ||
    !Array.isArray(observations)
  )
    throw new Error("Expected valid position, observations and review date");
  const seen = new Map();
  for (const row of observations) {
    if (
      row?.visible !== true ||
      (Object.hasOwn(row, "position") && row.position !== position) ||
      !allowed.has(row.skill)
    )
      continue;
    const at = day(row.date);
    if (at === null || at > now || now - at > 365) continue;
    const { low, high, skill } = row;
    if (!Number.isInteger(low) || !Number.isInteger(high) || low < 0 || high > 99 || low > high)
      continue;
    const prior = seen.get(skill);
    if (!prior || prior.at < at) seen.set(skill, { low, high, at });
    else if (prior.at === at) {
      prior.low = Math.min(prior.low, low);
      prior.high = Math.max(prior.high, high);
    }
  }
  const goalie = position === "G";
  const defender = position.endsWith("D");
  const categories = {
    Offense: goalie ? null : weighted(seen, sections.Offense),
    Defense: weighted(seen, goalie ? { goaltending: 1 } : sections.Defense),
    Physicals: goalie ? null : weighted(seen, sections.Physicals),
    Intangibles: weighted(seen, sections.Intangibles),
  };
  const profiles = goalie
    ? { Goalie: { goaltending: 1 } }
    : {
        Sniper: { shooting: 6, puck: 2, skating: 2 },
        Playmaker: { passing: 5, puck: 3, skating: 2 },
        "Two-way": {
          defence: defender ? 5 : 3,
          passing: 2,
          skating: 2,
          shooting: 1,
          ...(position === "C" ? { faceoffs: 2 } : {}),
        },
        Shutdown: { defence: defender ? 6 : 5, physical: 3, skating: 2 },
      };
  const roles = Object.entries(profiles).map(([name, weights]) => ({
    name,
    fit: weighted(seen, weights),
  }));
  // Stable ties retain declaration order. Never break them using hidden truth.
  roles.sort((a, b) => (b.fit?.low ?? -1) - (a.fit?.low ?? -1));
  return { categories, roles };
}

// External listings can have just F/D or no dated observations. A broad
// position is enough for discovery, never for a specific role assignment.
export function externalFit(listing, asOf) {
  const position = listing?.position;
  if (!["C", "LW", "RW", "LD", "RD", "G"].includes(position) || day(asOf) === null)
    return {
      categories: Object.fromEntries(Object.keys(sections).map((key) => [key, null])),
      roles: [],
    };
  return viewerFit(position, Array.isArray(listing.observations) ? listing.observations : [], asOf);
}
