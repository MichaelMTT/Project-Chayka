// Offline diagnostics only. Generate the reference panel internally so a real
// career or an unseen opponent can never supply the underlying skill values.
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { viewerFit } from "./roleFitPilot.mjs";
const positions = ["C", "LW", "RW", "LD", "RD", "G"];
const skills = (position) =>
  position === "G"
    ? ["goaltending"]
    : [
        "shooting",
        "passing",
        "puck",
        "defence",
        "physical",
        "skating",
        ...(position === "C" ? ["faceoffs"] : []),
      ];
function* panel(start) {
  for (let seed = start; seed < start + 8; seed++) {
    const league = createLeague({ ...defaultConfig(), seed, clubs: 8, games: 84, playoffClubs: 4 });
    if (league.source.kind !== "original") throw Error("Expected fictional reference panel");
    for (const player of Object.values(league.players)) if (player.status === "club") yield player;
  }
}
let reference;
function ranges() {
  if (reference) return reference;
  const sample = [...panel(8201)];
  reference = Object.fromEntries(
    positions.map((position) => {
      const pool = sample.filter((p) => p.position === position);
      const bands = Object.fromEntries(
        skills(position).map((skill) => {
          const values = pool.map((p) => p.ratings[skill]).sort((a, b) => a - b);
          if (values.length < 100 || !values.every((v) => Number.isInteger(v) && v >= 0 && v <= 99))
            throw Error("Invalid generated sample");
          return [
            skill,
            Object.freeze({
              low: values[Math.floor(0.05 * values.length)],
              high: values[Math.ceil(0.95 * values.length) - 1],
            }),
          ];
        }),
      );
      return [
        position,
        Object.freeze({
          kind: "fictional reference",
          position,
          n: pool.length,
          bands: Object.freeze(bands),
        }),
      ];
    }),
  );
  return reference;
}
// No inferred individual estimates or reports. These are positional frequencies
// for season-opening club rosters only. Never apply to juniors or imported players.
export function neutralReference(request) {
  if (request?.population !== "synthetic-opening-club" || !positions.includes(request.position))
    return null;
  return ranges()[request.position];
}
export function compareRoles(position, observations, asOf) {
  const profile = viewerFit(position, observations, asOf);
  const [top, ...rest] = profile.roles;
  // A single template (goalies) cannot demonstrate a style preference.
  const distinct = top.fit && rest.length && rest.every((r) => r.fit && r.fit.high < top.fit.low);
  return { ...profile, distinctRole: distinct ? top.name : null };
}
export function checkReference() {
  const counts = {};
  for (const p of panel(9201)) {
    const band = ranges()[p.position];
    for (const [skill, { low, high }] of Object.entries(band.bands)) {
      const row = (counts[p.position + "." + skill] ??= { n: 0, inside: 0, width: high - low });
      row.n++;
      row.inside += Number(p.ratings[skill] >= low && p.ratings[skill] <= high);
    }
  }
  return counts;
}
