import { benchOnly, keys } from "./sprintSkills238.mts";
import { profile } from "./firstProfile238.mjs";
const map = {
  shooting: "wristAccuracy wristPower snapAccuracy snapPower slapAccuracy slapPower shotVolume",
  passing: "passing offensiveAwareness outlet",
  defence: "gapControl stickChecking interception blocking defensiveAwareness",
  physical: "strength balance netFront",
  skating: "speed agility acceleration endurance",
  puck: "puckControl puckHandling",
  faceoffs: "faceoffs",
  goaltending:
    "glove blocker lowCoverage reboundControl positioning tracking lateralSpeed recovery",
};
// This is the private engine projection. Legacy fields describe the base
// already used by stock. No second bonus for inheriting it. Missing evidence
// of personality and technique never becomes a measurement.
export function linkedSkills(l, p, records) {
  if (!p || !p.ratings) return {};
  if (!p.real) return profile(l, p)?.skills ?? {};
  const skills = {};
  for (const key of keys) {
    const [scope, name] = key.split(".");
    if ((scope === "goalie") !== (p.position === "G")) continue;
    skills[key] = { kind: "unknown" };
    if (
      benchOnly.has(key) ||
      name === "composure" ||
      (scope === "goalie" && ["endurance", "puckHandling"].includes(name))
    )
      continue;
    const field = Object.keys(map).find((k) => map[k].split(" ").includes(name));
    const base = p.ratings[field];
    if (
      (scope === "goalie" && field === "passing" && base < 50) ||
      !Number.isInteger(base) ||
      base < 1 ||
      base > 99
    )
      continue;
    skills[key] = {
      kind: "legacy-prior",
      value: base,
      low: Math.max(1, base - 20),
      high: Math.min(99, base + 20),
    };
    if (key !== "skater.shotVolume") continue;
    const e = records?.get(p.id);
    if (
      !e ||
      !Number.isFinite(e.legacyPercentile) ||
      e.legacyPercentile < 0 ||
      e.legacyPercentile > 1 ||
      e.identity !== p.name + "|" + p.birth ||
      e.group !== (p.position.endsWith("D") ? "D" : "F") ||
      e.source !== "MoneyPuck.com" ||
      l.date < "2026-07-01" ||
      l.date >= "2027-07-01" ||
      !Number.isFinite(e.percentile) ||
      e.percentile < 0 ||
      e.percentile > 1 ||
      e.seconds < 18000 ||
      !Number.isSafeInteger(e.seconds) ||
      e.year !== 2025 ||
      p.estimatedBirth
    )
      continue;
    // A small opportunity-selection residual against the player's own broad
    // shooting prior. Never use volume for aim, velocity, or conversion.
    const offset = Math.round(8 * (e.percentile - e.legacyPercentile));
    skills[key] = { kind: "volume-model", value: 50 + offset, low: 25 + offset, high: 75 + offset };
  }
  return skills;
}

import { catalogue } from "./skillCatalogue.mjs";
import { firstPartyView, reviewedProfile } from "./firstProfile238.mjs";

// Viewer receives no private evidence table or vector. Only the already known
// broad dimensions of a contracted player at the user's club can seed bands.
// Role projections are labelled as priors, never saved as scout observations.
export function clubView(l, id) {
  const p = l.players[id];
  if (!p || p.id !== id) return null;
  if (p.clubId !== l.user || !p.contract || !["club", "minors"].includes(p.status))
    return reviewedProfile(l, id);
  const model = profile(l, p);
  const raw = linkedSkills(l, model ? { ...p, real: true } : p);
  const rows = [];
  const scope = { viewer: l.user, player: id, position: p.position };
  for (const [skill, x] of Object.entries(raw)) {
    if (x.kind !== "legacy-prior") continue;
    const prior = model?.skills[skill];
    const delta = prior?.kind === "fictional-prior" ? (prior.value - 50) * 0.4 : 0;
    const center = Math.round((x.value + delta) / 5) * 5;
    rows.push({
      ...scope,
      kind: "scout-range",
      visible: true,
      date: l.date,
      version: catalogue.version,
      skill,
      low: Math.max(1, center - 15),
      high: Math.min(99, center + 15),
    });
  }
  const out = firstPartyView(
    { ...scope, asOf: l.date, league: p.status === "club" ? "NHL" : "AHL" },
    rows,
  );
  return {
    ...out,
    source: model ? "Fictional model" : "Broad roster priors only",
    evidence: out.evidence.map((r) =>
      r.range
        ? {
            skill: r.skill,
            pillar: r.pillar,
            label: model ? "Model prior" : "Legacy prior",
            range: r.range,
          }
        : r,
    ),
  };
}
