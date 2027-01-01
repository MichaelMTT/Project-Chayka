// Synthetic prior experiment. Uses generated rosters only. No career or player input.
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { ageOf, overall } from "../src/renderer/sim/franchise/core.mts";
import { trait } from "../src/renderer/sim/franchise/form.mts";
const winger = {
  Sniper: { shooting: 6, puck: 2, skating: 2 },
  Playmaker: { passing: 5, puck: 3, skating: 2 },
  "Defensive forward": { defence: 5, skating: 2, puck: 2, physical: 1 },
  "PK forward": { defence: 5, skating: 4, physical: 1 },
};
const defender = {
  "Shutdown D": { defence: 5, physical: 3, skating: 2 },
  "Puck mover": { passing: 4, puck: 3, skating: 3 },
  "PK D": { defence: 6, physical: 2, skating: 2 },
};
function templates(position) {
  if (position === "C")
    return { ...winger, "PK forward": { defence: 4, skating: 3, faceoffs: 2, physical: 1 } };
  if (position === "LW" || position === "RW") return winger;
  if (position === "LD" || position === "RD") return defender;
  if (position === "G") return { Goalie: { goaltending: 1 } };
  throw Error("Position required");
}
// Only the offline generated benchmark authorizes exact fictional vectors.
// Missing components never redistribute weight. Overlap is not a forced choice.
export function roleBands(position, bands) {
  return Object.fromEntries(
    Object.entries(templates(position)).map(([name, weights]) => {
      let low = 0,
        high = 0;
      const total = Object.values(weights).reduce((a, b) => a + b);
      for (const [key, w] of Object.entries(weights)) {
        const a = bands?.[key];
        if (
          !Array.isArray(a) ||
          a.length !== 2 ||
          !Number.isFinite(a[0]) ||
          !Number.isFinite(a[1]) ||
          a[0] < 0 ||
          a[1] > 99 ||
          a[0] > a[1]
        )
          return [name, null];
        low += a[0] * w;
        high += a[1] * w;
      }
      return [name, [low / total, high / total]];
    }),
  );
}
function tilt(r, style) {
  // Deployment scenarios deliberately differ from fit weights. No feedback
  // from fit scores into generation. Preserve entire same-position vectors.
  switch (style) {
    case "neutral":
      return 0;
    case "finisher":
      return r.shooting - r.passing;
    case "distributor":
      return r.passing - r.shooting;
    case "legacy":
      return r.defence - r.shooting;
    case "checker":
      return r.defence - (r.shooting + r.passing) / 2;
    case "pressure":
      return (r.defence + r.skating) / 2 - r.shooting;
    case "crease":
      return (r.defence + r.physical) / 2 - r.passing;
    case "outlet":
      return (r.passing + r.puck) / 2 - r.physical;
    default:
      throw Error("Unknown style");
  }
}
const choices = {
  W: ["neutral", "finisher", "distributor", "legacy", "checker", "pressure"],
  D: ["neutral", "crease", "outlet"],
  G: ["neutral"],
};
export function generatedPanel(start) {
  if (!Number.isSafeInteger(start) || start < 1 || start > 100000)
    throw Error("Panel seed required");
  const pool = [];
  for (let seed = start; seed < start + 24; seed++) {
    const l = createLeague({ ...defaultConfig(), seed, clubs: 8, games: 84, playoffClubs: 4 });
    if (l.source.kind !== "original") throw Error("Fictional careers only");
    for (const p of Object.values(l.players))
      if (p.status === "club")
        pool.push({ position: p.position, age: ageOf(l, p), ovr: overall(p), r: p.ratings });
  }
  return function compare(position, ovr, age, style, trial) {
    const roles = templates(position);
    const group = position === "G" ? "G" : position.endsWith("D") ? "D" : "W";
    if (!choices[group].includes(style)) throw Error("Incompatible style");
    if (
      !Number.isInteger(age) ||
      age < 18 ||
      age > 40 ||
      !Number.isInteger(ovr) ||
      !Number.isSafeInteger(trial) ||
      trial < 0
    )
      return null;
    const rows = pool.filter((p) => p.position === position && p.ovr === ovr);
    if (rows.length < 12) return null;
    const weights = rows.map(
      (p) =>
        Math.exp(Math.max(-2, Math.min(2, tilt(p.r, style) / 8))) / (1 + Math.abs(p.age - age) / 8),
    );
    const total = weights.reduce((a, b) => a + b);
    let draw = trait([start, position, trial].join("/"), 238) * total;
    const donor = rows.find((_, i) => (draw -= weights[i]) <= 0) ?? rows.at(-1);
    const keys = new Set(Object.values(roles).flatMap((w) => Object.keys(w)));
    const exact = {},
      ranges = {};
    for (const k of keys) {
      const v = donor.r[k];
      exact[k] = [v, v];
      const values = rows.map((p) => p.r[k]).sort((a, b) => a - b);
      ranges[k] = [
        values[Math.floor(values.length * 0.05)],
        values[Math.ceil(values.length * 0.95) - 1],
      ];
    }
    return {
      n: rows.length,
      ovr: overall({ position, ratings: donor.r }),
      synthetic: roleBands(position, exact),
      reference: roleBands(position, ranges),
    };
  };
}
