// node scripts/jointMatrix238.mjs --draw204 > trials/ledger.json
// node scripts/drawLedger238.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogue } from "./skillCatalogue.mjs";
import { benchOnly, keys } from "./sprintSkills238.mts";
const { rows, offIce } = JSON.parse(
  readFileSync(new URL("../trials/ledger.json", import.meta.url), "utf8").replace(/^\uFEFF/, ""),
);
assert.deepEqual(Object.keys(rows), keys);
assert.equal(keys.length, 42);
assert.deepEqual(offIce.sort(), [...benchOnly].sort());
const mechanisms = {
  skater: {
    shotVolume: "Shoot decision, plus legacy shooting",
    primaryDistribution: "Primary assists / 60",
    passing: "Pass error under pressure",
    puckControl: "Resist stick check",
    faceoffs: "Draw threshold, not assignment",
    offensiveAwareness: "Support movement",
    gapControl: "Defensive gap target",
    stickChecking: "Stick takeaway",
    interception: "Cut a pass in lane",
    blocking: "Shot lane block",
    netFront: "Inside position in contact near net",
    defensiveAwareness: "Marking adjustment",
    speed: "Near-cap speed",
    acceleration: "Below-cap grip",
    agility: "Turning",
    endurance: "Skating energy cost",
    strength: "Retention through body contact",
    balance: "Contact balance",
    composure: "Pressured release miss threshold",
    learning: "Position practice or mentoring prompt",
    leadership: "Letter or mentoring prompt",
  },
  goalie: {
    outlet: "Lead a moving outlet target, possession gain unproven",
    puckHandling: "Loose puck intervention",
    stopping: "Save fraction",
    glove: "Glove reach",
    blocker: "Blocker reach",
    lowCoverage: "Low reach",
    reboundControl: "Rebound probability",
    positioning: "Lateral angle target",
    tracking: "Reveal delay and residual read error",
    lateralSpeed: "Sideways push",
    recovery: "Post-save posture and movement",
    endurance: "Movement load response, small effect",
    composure: "Late pressure cover decision",
    learning: "Mentoring prompt",
    leadership: "Mentor prompt",
  },
};
for (const k of ["wrist", "snap", "slap"]) {
  mechanisms.skater[k + "Accuracy"] = "Family miss threshold, legacy dominant";
  mechanisms.skater[k + "Power"] = "Family flight ticks";
}
console.log("# Draw204 coverage, synthetic perturbations\n");
console.log(
  "Seeds 9353001–3, first game, one home skill at a time at 40/60 vs neutral 50. Reads count nonzero lookups, including repeated frames. Changes are distinct whole reports out of six contrasts, not independent opportunities, effect size or direction. A zero cannot prove the mechanism is absent. No report is a real-player measurement.\n",
);
console.log(
  "| Skill | Pillar | Reads | Changed / 6 | Actual use | Supplied career |\n|---|---|---:|---:|---|---|",
);
for (const key of keys) {
  const [scope, k] = key.split("."),
    m = mechanisms[scope][k],
    { reads, changed } = rows[key];
  assert.ok(m && Number.isInteger(reads) && changed >= 0 && changed <= 6);
  const advisory = benchOnly.has(key),
    benchmark = ["primaryDistribution", "stopping"].includes(k);
  const role = benchmark
    ? "Benchmark"
    : advisory
      ? "Advice"
      : changed
        ? "Report changed"
        : reads
          ? "Read only"
          : "No opportunity";
  const real = advisory
    ? "Evidence only"
    : k === "shotVolume"
      ? "Optional model or fallback"
      : k === "composure" || key === "goalie.endurance" || key === "goalie.puckHandling"
        ? "Unknown"
        : "Legacy fallback";
  if (advisory) assert.equal(reads + changed, 0);
  console.log(
    "| " +
      [
        key,
        catalogue.entries.find((e) => e.id === key).category,
        reads,
        changed,
        role + " — " + m,
        real,
      ].join(" | ") +
      " |",
  );
}
console.log(
  "\nGenerated players use stable fictional priors. Legacy broad ratings remain base inputs, with no second delta for an inherited or missing grade. Optional private MoneyPuck.com 2025–26 five-on-five shot volume is a shrunk opportunity proxy only, requiring a verified identity, position group, valid season and 300 minutes. No private inputs included. Benchmarks require actual reports. Advisory uses select at most one existing review prompt. Neither adds growth, leadership or morale bonuses. The paired panel measures aggregate results, not the accuracy of these traits. Shootouts still use the legacy formula.",
);
console.log(
  "\nAdditional draw204 controlled checks (sprintProbe238.mjs): matched snap aim and pressure composure changed a miss to a pending attempt, with no composure change outside pressure. Snap power moved arrival by one tick at 5 of 48 distances. Low coverage 40 to 60 produced 98 extra stops across 2,700 fixed contacts, with no gains in other regions. Goalie composure changed a late tied cover decision at 16.5 feet with a first-period control. These are sensitivity checks, not calibrated effect sizes.",
);
