// Offline dependency specification. No conversion from observations to match ratings.
import { catalogue } from "./skillCatalogue.mjs";

const skater = {
  shotVolume: ["shooting", "open shooting opportunity"],
  primaryDistribution: ["puck", "pass selected with final lane available"],
  passing: ["puck", "pass released"],
  puckControl: ["puck + hands", "carrier challenged"],
  faceoffs: ["faceoffs + draws", "draw contested"],
  offensiveAwareness: ["puck", "support route requested"],
  gapControl: ["defence", "defender closing on controlled entry"],
  stickChecking: ["defence", "stick in reach"],
  interception: ["defence", "pass crosses lane"],
  blocking: ["defence + block", "skater in release lane"],
  netFront: ["defence", "crease contested"],
  defensiveAwareness: ["defence", "weak side coverage assignment"],
  speed: ["skating + burst", "straight stride at speed"],
  acceleration: ["skating + burst", "stride below speed limit"],
  agility: ["skating + edges", "turn requested"],
  endurance: ["energy drain", "loaded shift"],
  strength: ["physical + power", "body contact"],
  balance: ["physical + edges", "post-contact recovery"],
};
for (const type of ["wrist", "snap", "slap"]) {
  skater[type + "Accuracy"] = ["shooting + release", type + " aimed release"];
  skater[type + "Power"] = ["shooting + power", type + " puck release"];
}
const goalie = {
  outlet: ["puck", "goalie pass released"],
  puckHandling: ["puck", "goalie collects rim"],
  glove: ["goaltending + reflex", "glove side reach"],
  blocker: ["goaltending + reflex", "blocker side reach"],
  lowCoverage: ["goaltending", "low shot"],
  reboundControl: ["goaltending + smother", "deflected save"],
  positioning: ["goaltending", "before shot release"],
  tracking: ["goaltending + reflex", "screened release"],
  lateralSpeed: ["goaltending + cross", "lateral push"],
  recovery: ["goaltending", "return from butterfly"],
  endurance: ["energy drain", "goalie workload"],
};
const offIce = {
  stopping: "benchmark",
  learning: "development",
  leadership: "morale",
  composure: "scouting",
};
export const routes = Object.freeze(
  catalogue.entries.map((row) => {
    const [scope, key] = row.id.split(".");
    const lane = offIce[key] ?? "match";
    const [overlap, opportunity] =
      lane === "match" ? (scope === "skater" ? skater : goalie)[key] : [null, null];
    return Object.freeze({
      id: row.id,
      scope,
      evidence: row.evidence,
      lane,
      overlap,
      opportunity,
      target: lane === "match" ? scope + "." + row.mechanism : null,
    });
  }),
);

// An isolation experiment routes one synthetic perturbation at a time.
// An absent event, untyped release or mixed input must never become a default.
export function syntheticProbe(change, event) {
  if (
    !change ||
    change.origin !== "synthetic" ||
    Object.keys(change).length !== 3 ||
    !Object.hasOwn(change, "id") ||
    !Object.hasOwn(change, "delta") ||
    !Object.hasOwn(change, "origin") ||
    !Number.isFinite(change.delta) ||
    change.delta === 0
  )
    return null;
  const route = routes.find((r) => r.id === change.id);
  if (!route?.target || event?.scope !== route.scope || event.opportunity !== route.opportunity)
    return null;
  return { target: route.target, delta: change.delta };
}
