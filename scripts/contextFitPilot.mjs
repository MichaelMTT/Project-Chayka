/**
 * Offline skater shortlist. Supply only already-eligible, available players
 * for one slot. A trade/FA result means investigate, never execute or price.
 * No OVR input, role bonuses, team changes or writes to the evidence.
 */
import { viewerFit } from "./roleFitPilot.mjs";

// Broad shooting/skating evidence cannot identify these subskills.
export const unavailableSkills = Object.freeze([
  "wristShot",
  "shotPower",
  "acceleration",
  "endurance",
  "agility",
]);

const project = (p, date) =>
  viewerFit(p.position, Array.isArray(p.observations) ? p.observations : [], date);
const skater = (p) => ["C", "LW", "RW", "LD", "RD"].includes(p.position);
const role = (profile, name) => profile.roles.find((r) => r.name === name)?.fit;

// Scenario weights are illustrative, not calibrated effects or win odds.
function need(deployment, mate, opponent) {
  if (deployment === "PK") return { Shutdown: 3, "Two-way": 1 };
  if (deployment === "EV") {
    const attack = opponent.categories.Offense;
    const cover = mate.categories.Defense;
    if (!attack || !cover) return null;
    if (attack.low > cover.high) return { Shutdown: 2, "Two-way": 3 };
    if (attack.high >= cover.low) return null;
  }
  const shooter = role(mate, "Sniper");
  const passer = role(mate, "Playmaker");
  if (!shooter || !passer) return null;
  const support = deployment === "PP" ? 1 : 2;
  if (passer.low > shooter.high) return { Sniper: 4, "Two-way": support };
  if (shooter.low > passer.high) return { Playmaker: 4, "Two-way": support };
  return null;
}

function composite(profile, weights) {
  if (!weights) return null;
  let low = 0,
    high = 0,
    total = 0;
  for (const [name, w] of Object.entries(weights)) {
    const fit = role(profile, name);
    if (!fit) return null;
    low += fit.low * w;
    high += fit.high * w;
    total += w;
  }
  return { low: Math.floor(low / total), high: Math.ceil(high / total) };
}

export function contextualChoice({ slot, deployment, asOf, teammate, opponent, candidates }) {
  if (!["C", "LW", "RW", "LD", "RD"].includes(slot) || !["EV", "PP", "PK"].includes(deployment))
    throw new Error("Expected skater slot and deployment");
  const weights =
    deployment === "PK"
      ? need(deployment)
      : !skater(teammate) || (deployment === "EV" && !skater(opponent))
        ? null
        : need(
            deployment,
            project(teammate, asOf),
            deployment === "EV" ? project(opponent, asOf) : null,
          );
  const ids = new Set([teammate.id, opponent.id]);
  if (ids.size !== 2) throw new Error("Duplicate participant");
  const options = [];
  for (const p of candidates) {
    if (p.position !== slot) continue;
    if (
      typeof p.id !== "string" ||
      !p.id.trim() ||
      ids.has(p.id) ||
      !["line", "freeAgent", "trade"].includes(p.source)
    )
      throw new Error("Invalid option or duplicate identity");
    ids.add(p.id);
    options.push({ id: p.id, source: p.source, fit: composite(project(p, asOf), weights) });
  }
  options.sort((a, b) => (b.fit?.low ?? -1) - (a.fit?.low ?? -1) || (a.id < b.id ? -1 : 1));
  // Stay put on sparse evidence or overlapping intervals. A ranking alone
  // does not justify a transaction or a forced change to an existing line.
  const [first, ...rest] = options;
  const clear =
    first?.fit && rest.length > 0 && rest.every((r) => r.fit && first.fit.low > r.fit.high);
  return { weights, options, choice: clear ? first.id : null };
}
