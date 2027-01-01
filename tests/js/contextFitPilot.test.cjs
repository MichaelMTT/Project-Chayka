const test = require("node:test");
const assert = require("node:assert/strict");
const { contextualChoice, unavailableSkills } = require("../../scripts/contextFitPilot.mjs");
const { average } = require("../../src/renderer/engine/curve.mts");
const asOf = "2027-01-01";
const skater = (id, ratings, position = "LW", source = "line") => ({
  id,
  position,
  source,
  observations: Object.entries(ratings).map(([skill, value]) => ({
    skill,
    low: value - 1,
    high: value + 1,
    date: asOf,
    visible: true,
  })),
  get overall() {
    throw Error("hidden overall");
  },
  get potential() {
    throw Error("hidden future");
  },
});
const base = {
  shooting: 95,
  passing: 55,
  skating: 82,
  puck: 80,
  physical: 70,
  defence: 70,
  faceoffs: 80,
};
const creator = { ...base, shooting: 55, passing: 95, faceoffs: 65 };
const teammate = skater("mate", creator, "C");
const opponent = skater("rival", { shooting: 55, passing: 55, puck: 55 }, "RW");
const dangerous = skater("rival", { shooting: 91, passing: 91, puck: 91 }, "RW");
const candidates = [
  skater("incumbent", base),
  skater("creator", { ...creator, shooting: 65, puck: 87 }, "LW", "freeAgent"),
  skater(
    "checker",
    { ...base, shooting: 55, passing: 65, defence: 98, physical: 97, skating: 92 },
    "LW",
    "trade",
  ),
];
const review = (overrides = {}) =>
  contextualChoice({
    asOf,
    slot: "LW",
    deployment: "EV",
    teammate,
    opponent,
    candidates,
    ...overrides,
  });

test("equal-overall centres and unchanged wings produce complementary needs", () => {
  assert.equal(Math.round(average(base, "C")), Math.round(average(creator, "C")));
  assert.equal(
    Math.round(average(base, "LW")),
    Math.round(average({ ...creator, shooting: 65, puck: 87 }, "LW")),
  );
  assert.equal(review().choice, "incumbent");
  assert.equal(review({ teammate: skater("mate", base, "C") }).choice, "creator");
});

test("deployment and matchup redirect attention without changing underlying evidence", () => {
  const before = structuredClone(candidates.map((p) => p.observations));
  assert.equal(review({ opponent: dangerous }).choice, "checker");
  assert.equal(review({ deployment: "PP", opponent: dangerous }).choice, "incumbent");
  assert.equal(review({ deployment: "PK" }).choice, "checker");
  assert.deepEqual(
    candidates.map((p) => p.observations),
    before,
  );
  for (const o of review().options) assert.ok(o.fit.low < o.fit.high && o.fit.high <= 99);
  assert.deepEqual(review(), review({ candidates: [...candidates].reverse() }));
});

test("sparse, stale or overlapping evidence yields no automatic recommendation", () => {
  assert.equal(review({ teammate: skater("mate", {}, "C") }).choice, null);
  assert.equal(review({ asOf: "2028-01-02" }).choice, null);
  assert.equal(review({ candidates: [...candidates, skater("unknown", {})] }).choice, null);
  assert.equal(review({ candidates: [...candidates, skater("tie", base)] }).choice, null);
  assert.equal(review({ candidates: [candidates[0]] }).choice, null);
  assert.equal(review({ candidates: [] }).choice, null);
  assert.throws(() => review({ candidates: [...candidates, candidates[0]] }));
});

test("unsupported subskills and hidden grades never alter comparison", () => {
  const extra = Object.fromEntries(unavailableSkills.map((k) => [k, 98]));
  const alt = skater("incumbent", { ...base, ...extra });
  alt.observations.push({
    visible: false,
    get skill() {
      throw Error("hidden skill");
    },
  });
  assert.deepEqual(review({ candidates: [alt, ...candidates.slice(1)] }), review());
});

test("No skater decisions from goalie defence or irrelevant opposing observations", () => {
  const goalie = skater("net", { goaltending: 62 }, "G");
  const result = review({ teammate: goalie, opponent: dangerous });
  assert.equal(result.choice, null);
  assert.equal(result.weights, null);
  const absent = {
    id: "other",
    position: "G",
    get observations() {
      throw Error("unused");
    },
  };
  for (const deployment of ["PP", "PK"])
    assert.deepEqual(review({ deployment, opponent: absent }), review({ deployment }));
});
