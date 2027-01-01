const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  rankProspects,
  selectProspectRanks,
} = require("../../src/renderer/sim/franchise/prospectRanks.mts");
const { evenly } = require("../../src/renderer/sim/franchise/scoutViews.mts");

function entry(id, fields = {}) {
  return {
    id,
    name: id,
    position: "C",
    team: "Example University",
    league: "NCAA",
    year: 2027,
    eligibility: "eligible",
    ...fields,
  };
}

test("ranks eligible prospects independently by year and by ranking source", () => {
  const inputs = [
    entry("a", { observedScore: 8, observedKnowledge: 40, publicScore: 6 }),
    entry("b", { observedScore: 7, observedKnowledge: 60, publicScore: 9 }),
    entry("c", { year: 2028, observedScore: 6, observedKnowledge: 40, publicScore: 1 }),
  ];
  const ranks = rankProspects(inputs);
  assert.deepEqual(
    ranks.map(({ id, orgRank, publicRank }) => [id, orgRank, publicRank]),
    [
      ["a", 1, 2],
      ["b", 2, 1],
      ["c", 1, 1],
    ],
  );
  assert.deepEqual(
    selectProspectRanks(ranks, 2027, "public-top-100").map(({ id }) => id),
    ["b", "a"],
  );
});

test("does not synthesize ranks, confidence, movement or hidden rating fields", () => {
  const inputs = [
    entry("scouted", { observedScore: 0, observedKnowledge: 1, observedConfidence: "Low" }),
    entry("unseen", { observedScore: 100, observedConfidence: "High", overall: 99, potential: 99 }),
    entry("invalid", { observedScore: NaN, observedKnowledge: 20, publicScore: Infinity }),
    entry("unknown", { eligibility: "unknown", publicScore: 100 }),
    entry("watch", { eligibility: "watchlist-only", publicScore: 100 }),
    entry("too-young", { eligibility: "ineligible", observedScore: 100, observedKnowledge: 70 }),
  ];
  const rows = rankProspects(inputs.map(Object.freeze));
  const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
  assert.equal(byId.scouted.orgRank, 1);
  assert.equal(byId.scouted.confidence, "Low");
  assert.ok(rows.every((row) => row.publicRank === null && row.rankMovement === null));
  for (const id of ["unseen", "invalid", "unknown", "watch", "too-young"]) {
    assert.equal(byId[id].orgRank, null);
    assert.equal(byId[id].confidence, null);
  }
  assert.deepEqual(Object.keys(byId.unseen).sort(), [
    "confidence",
    "eligibility",
    "id",
    "league",
    "name",
    "observedOn",
    "orgRank",
    "position",
    "publicAsOf",
    "publicRank",
    "publicSource",
    "rankMovement",
    "team",
    "year",
  ]);
  assert.deepEqual(
    selectProspectRanks(rows, 2027)
      .map(({ id }) => id)
      .sort(),
    ["invalid", "scouted", "unseen"],
  );
  assert.deepEqual(selectProspectRanks(rows, 2027, "public-top-100"), []);
});

test("ties and unranked entries honor the existing deterministic board order", () => {
  const inputs = ["p1", "p2", "p3", "p4"].map((id) =>
    entry(id, { observedScore: 8, observedKnowledge: 40, publicScore: 7 }),
  );
  inputs.push(...["p5", "p6"].map((id) => entry(id)));
  const expected = ["p1", "p2", "p3", "p4"].sort(evenly).concat(["p5", "p6"].sort(evenly));
  const rows = rankProspects(inputs);
  assert.deepEqual(
    rows.map(({ id }) => id),
    expected,
  );
  assert.deepEqual(rankProspects(inputs.slice().reverse()), rows);
});

test("top 100 views cap only ranked eligible rows and leave whole-class ranks intact", () => {
  const inputs = Array.from({ length: 102 }, (_, i) =>
    entry(`p${i}`, { observedScore: i, observedKnowledge: 50, publicScore: 102 - i }),
  );
  const ranks = rankProspects(inputs);
  const own = selectProspectRanks(ranks, 2027, "org-top-100");
  const publicView = selectProspectRanks(ranks, 2027, "public-top-100");
  assert.equal(own.length, 100);
  assert.equal(publicView.length, 100);
  assert.equal(own[0].id, "p101");
  assert.equal(publicView[0].id, "p0");
  assert.equal(publicView[0].orgRank, 102);
  assert.equal(selectProspectRanks(ranks, 2027).length, 102);
  assert.deepEqual(selectProspectRanks(ranks, 2029), []);
});
