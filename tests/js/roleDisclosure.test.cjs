const test = require("node:test");
const assert = require("node:assert/strict");
const { externalFit, viewerFit } = require("../../scripts/roleFitPilot.mjs");
const { contextualChoice, unavailableSkills } = require("../../scripts/contextFitPilot.mjs");

const asOf = "2027-01-01";
const obs = (skill, low, high = low, date = asOf) => ({ skill, low, high, date, visible: true });
const denied = (field) => {
  throw Error("Read private field " + field);
};
const publicProfile = Object.freeze(
  ["shooting", "passing", "puck", "defence", "skating", "physical", "faceoffs"].map((skill) =>
    Object.freeze(obs(skill, 74, 82)),
  ),
);

function athlete(id, position, observations, source = "line") {
  return Object.freeze({
    id,
    position,
    observations,
    source,
    get ratings() {
      return denied("ratings");
    },
    get potential() {
      return denied("potential");
    },
    get overall() {
      return denied("overall");
    },
    get personality() {
      return denied("personality");
    },
  });
}

test("external category and role disclosure ignores raw attributes and unsupported subskills", () => {
  const unknown = {
    categories: { Offense: null, Defense: null, Physicals: null, Intangibles: null },
    roles: [],
  };
  const unqualified = {
    position: "F",
    get observations() {
      return denied("broad external listing observations");
    },
  };
  assert.deepEqual(externalFit(unqualified, asOf), unknown);
  assert.deepEqual(externalFit(null, asOf), unknown);
  assert.deepEqual(externalFit({ position: "G", observations: null }, asOf), {
    ...unknown,
    roles: [{ name: "Goalie", fit: null }],
  });
  const hidden = {
    visible: false,
    get skill() {
      return denied("unseen skill");
    },
  };
  const partial = [
    null,
    hidden,
    ...unavailableSkills.map((skill) => obs(skill, 99)),
    obs("wristShot", 99),
    obs("leadership", 89, 98),
    obs("learning", 99, 99, "2027-01-02"),
    obs("shooting", 92, 98),
    obs("puck", 80, 85),
    obs("skating", 84, 90),
  ];
  assert.deepEqual(externalFit(athlete("external", "RW", partial), asOf), {
    categories: unknown.categories,
    roles: [
      { name: "Sniper", fit: { low: 88, high: 94 } },
      { name: "Playmaker", fit: null },
      { name: "Two-way", fit: null },
      { name: "Shutdown", fit: null },
    ],
  });
});

test("goalie role and defensive category use dated goalie ranges and ignore skater grades", () => {
  const evidence = [obs("goaltending", 82, 87), obs("goaltending", 77, 88)];
  const extra = [
    ...publicProfile.map(({ skill }) => obs(skill, 99)),
    obs("goaltending", 99, 99, "2027-01-02"),
    obs("goaltending", 1, 1, "2025-12-31"),
    obs("leadership", 70, 74),
    obs("learning", 80, 85),
  ];
  const result = externalFit(athlete("starter", "G", [...evidence, ...extra]), asOf);
  assert.deepEqual(result, {
    categories: {
      Offense: null,
      Defense: { low: 77, high: 88 },
      Physicals: null,
      Intangibles: { low: 75, high: 80 },
    },
    roles: [{ name: "Goalie", fit: { low: 77, high: 88 } }],
  });
  assert.deepEqual(viewerFit("G", [...extra, ...evidence].reverse(), asOf), result);
});

test("context ties keep stable public ordering, abstain and never expose goalie or private fields", () => {
  const opponent = athlete("opponent", "G", [obs("goaltending", 91, 97)]);
  const teammate = athlete("mate", "C", publicProfile);
  const hiddenGoalie = {
    position: "G",
    get id() {
      return denied("out-of-slot goalie id");
    },
  };
  const left = athlete("z-line", "LW", publicProfile);
  const right = athlete("a-trade", "LW", [...publicProfile].reverse(), "trade");
  const pending = athlete("unknown", "LW", [], "freeAgent");
  const read = (candidates) =>
    contextualChoice({ slot: "LW", deployment: "PK", teammate, opponent, candidates, asOf });
  const result = read([pending, left, hiddenGoalie, right]);
  assert.deepEqual(result, read([right, hiddenGoalie, pending, left]));
  assert.deepEqual(result.options, [
    { id: "a-trade", source: "trade", fit: { low: 74, high: 82 } },
    { id: "z-line", source: "line", fit: { low: 74, high: 82 } },
    { id: "unknown", source: "freeAgent", fit: null },
  ]);
  assert.equal(result.choice, null);
  assert.equal(read([left, right]).choice, null);
  assert.throws(
    () =>
      contextualChoice({ slot: "G", deployment: "EV", teammate, opponent, candidates: [], asOf }),
    /Expected skater slot/,
  );
});
