import { worldGrade } from "../src/renderer/sim/franchise/worldGrade.mts";
import { ageOf } from "../src/renderer/sim/franchise/core.mts";
import { benchOnly, keys } from "./sprintSkills238.mts";
import { catalogue } from "./skillCatalogue.mjs";
import { viewSkills } from "./viewSkills238.mts";

// Synthetic reference scale, 50 is a neutral player-specific adjustment,
// never an NHL scouting grade. A single style is internal to generation.
// No matching bonus for choosing a line or filtering by the same archetype.
const styles = {
  finisher: "wristAccuracy snapAccuracy wristPower snapPower shotVolume netFront",
  distributor: "passing offensiveAwareness puckControl agility",
  checker: "stickChecking defensiveAwareness interception endurance balance",
  stayHome: "gapControl defensiveAwareness stickChecking blocking strength",
  outlet: "passing puckControl offensiveAwareness acceleration",
  point: "slapAccuracy slapPower blocking passing",
  positional: "positioning lowCoverage tracking reboundControl",
  mobile: "recovery lateralSpeed blocker glove",
  handler: "puckHandling outlet composure tracking",
};
const clamp = (a, b, n) => Math.max(a, Math.min(b, n));
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function profile(l, p) {
  if (!p || p.real || p.estimatedBirth || l.source?.kind !== "original" || l.players[p.id] !== p)
    return null;
  const age = ageOf(l, p);
  if (!Number.isInteger(age) || age < 15 || age > 60) return null;
  const id = l.config.seed + "|" + p.id;
  const goalie = p.position === "G",
    d = ["LD", "RD"].includes(p.position);
  const choices = goalie
    ? ["positional", "mobile", "handler"]
    : d
      ? ["stayHome", "outlet", "point"]
      : ["finisher", "distributor", "checker"];
  const style = choices[hash(id) % choices.length];
  const skills = {};
  for (const key of keys) {
    if (goalie !== key.startsWith("goalie.")) continue;
    if (benchOnly.has(key)) {
      skills[key] = { kind: "unknown" };
      continue;
    }
    const name = key.split(".")[1];
    const peak = goalie ? 27 : ["speed", "acceleration", "agility"].includes(name) ? 23 : 26;
    const phase = Math.min(0, age - peak) * 0.6 - Math.max(0, age - peak - 4) * 0.55;
    const special = styles[style].split(" ").includes(name);
    const tilt = special ? 6 : -1;
    const jitter = (hash(id + "|" + key) % 11) - 5;
    const value = clamp(32, 68, Math.round(50 + phase + tilt + jitter));
    skills[key] = { kind: "fictional-prior", value, low: value - 23, high: value + 23 };
  }
  return { style, skills };
}

// For a given player only use the club's dated, disclosed observations.
// League reference is a position-matched distribution of disclosed ranges,
// never a hidden roster average. Changing league cannot change match inputs.
export function firstPartyView(view, reports, peers = []) {
  const v = viewSkills(view, reports);
  const ranges = Object.values(v.categories);
  const overall = ranges.every(Boolean)
    ? {
        low: Math.floor(ranges.reduce((n, r) => n + r.low, 0) / 4),
        high: Math.ceil(ranges.reduce((n, r) => n + r.high, 0) / 4),
      }
    : null;
  const seen = new Set([view.player]);
  const refs = [];
  if (overall)
    for (const p of peers) {
      if (
        p.league !== view.league ||
        !view.league ||
        p.position !== view.position ||
        !p.player ||
        seen.has(p.player)
      )
        continue;
      seen.add(p.player);
      const r = firstPartyView({ ...view, player: p.player }, reports).nhlEstimate;
      if (r) refs.push(r);
    }
  const n = refs.length;
  const local =
    overall && n >= 10
      ? {
          low: Math.floor((100 * refs.filter((p) => p.high < overall.low).length) / n),
          high: Math.ceil((100 * refs.filter((p) => p.low <= overall.high).length) / n),
          n,
        }
      : null;
  // Feed only disclosed range endpoints to the existing league scale.
  // The NHL midpoint, role scores and hypothetical transfer never enter play.
  const endpoint = (grade) =>
    view.league === "NHL"
      ? grade
      : worldGrade(view.league, view.player, view.position, view.age, grade)?.local;
  const low = overall && endpoint(overall.low),
    high = overall && endpoint(overall.high);
  const leagueEstimate =
    Number.isFinite(low) && Number.isFinite(high) && low < high ? { low, high } : null;
  return { ...v, nhlEstimate: overall, leagueEstimate, leaguePercentile: local };
}
import { attributeEvidence } from "../src/renderer/sim/franchise/attributeEvidence.mts";

// Only actual saved scoped pro reviews. A shooting percentage is not shot
// volume, and save percentage cannot identify glove or blocker technique.
export function reviewedProfile(l, id) {
  const p = l.players[id];
  if (!p || p.id !== id) return null;
  const view = { player: id, position: p.position, viewer: l.user, asOf: l.date };
  const source = attributeEvidence(l, p);
  const rows = [];
  if (source?.source === "Scout review" && p.position === "C") {
    const match = /^(\d+)[\u2013-](\d+)$/.exec(
      source.rows.find((r) => r.name === "Faceoffs")?.label ?? "",
    );
    if (match)
      rows.push({
        player: id,
        position: p.position,
        viewer: l.user,
        kind: "scout-range",
        visible: true,
        version: catalogue.version,
        skill: "skater.faceoffs",
        date: source.date,
        low: +match[1],
        high: +match[2],
      });
  }
  return firstPartyView(view, rows);
}
