const test = require("node:test");
const assert = require("node:assert/strict");
const { viewerFit } = require("../../scripts/roleFitPilot.mjs");
const date = "2027-01-01";
const observe = (skill, low = 70, high = 80) => ({ skill, low, high, date, visible: true });
const base = ["shooting", "skating", "passing", "puck", "physical", "faceoffs", "defence"].map(
  (s) => observe(s),
);
const review = (rows, pos = "C") => viewerFit(pos, rows, date);

test("position-specific role weights keep bounds separate from skills and personality", () => {
  const example = (key) => review(base.map((r) => (r.skill === key ? observe(key, 95, 99) : r)));
  assert.equal(example("shooting").roles[0].name, "Sniper");
  assert.equal(example("passing").roles[0].name, "Playmaker");
  assert.equal(example("defence").roles[0].name, "Shutdown");
  assert.equal(example("faceoffs").roles[0].name, "Two-way");
  assert.deepEqual(example("shooting").categories.Offense, { low: 78, high: 87 });
  assert.equal(example("defence").categories.Intangibles, null);
  const withReports = review([...base, observe("leadership"), observe("learning", 65, 77)]);
  assert.deepEqual(withReports.categories.Intangibles, { low: 67, high: 79 });
  assert.deepEqual(withReports.roles, review(base).roles);
});

test("goalie fit uses only supported goaltending evidence", () => {
  const g = review([...base, observe("goaltending", 80, 89)], "G");
  assert.deepEqual(g.roles, [{ name: "Goalie", fit: { low: 80, high: 89 } }]);
  assert.deepEqual(g.categories, {
    Offense: null,
    Defense: { low: 80, high: 89 },
    Physicals: null,
    Intangibles: null,
  });
  assert.equal(review(base, "G").roles[0].fit, null);
});

test("no hidden, stale, future, invalid or partial evidence leaks into complete summaries", () => {
  const missing = base.filter((x) => x.skill !== "shooting");
  const hidden = {
    visible: false,
    get skill() {
      throw Error("Read hidden field");
    },
  };
  const rows = [
    ...missing,
    hidden,
    observe("potential", 99, 99),
    observe("shooting", 90, 70),
    ...["2025-12-31", "2027-01-02", "2026-02-30"].map((date) => ({ ...observe("shooting"), date })),
  ];
  const result = review(rows);
  assert.deepEqual(result, review(missing));
  assert.equal(result.categories.Offense, null);
  assert.equal(result.roles.find((x) => x.name === "Sniper").fit, null);
  assert.equal(result.roles[0].name, "Playmaker");
  assert.throws(() => viewerFit("C", base, "2027-02-29"));
});

test("same-day disagreements widen uncertainty, dated replacement and ties are stable", () => {
  const rows = Object.freeze(
    [...base, observe("passing", 50, 99), { ...observe("passing", 0, 1), date: "2026-12-25" }].map(
      Object.freeze,
    ),
  );
  const fit = review(rows);
  assert.deepEqual(fit, review([...rows].reverse()));
  assert.deepEqual(fit.categories.Offense, { low: 63, high: 87 });
  assert.deepEqual(
    review(base).roles.map((r) => r.name),
    ["Sniper", "Playmaker", "Two-way", "Shutdown"],
  );
  const noDraws = base.filter((x) => x.skill !== "faceoffs");
  const twoWay = (p) => review(noDraws, p).roles.find((x) => x.name === "Two-way").fit;
  assert.equal(twoWay("C"), null);
  assert.deepEqual(twoWay("LW"), { low: 70, high: 80 });
});

test("external listings with sparse, null or broad evidence keep all four headings without role invention", () => {
  const { externalFit } = require("../../scripts/roleFitPilot.mjs");
  for (const listing of [
    null,
    { position: "F", observations: base },
    { position: "D", observations: base },
    { position: null, observations: base },
    { position: "C", observations: null },
    { position: "G", observations: [null, observe("goaltending", null, null)] },
  ]) {
    const result = externalFit(listing, date);
    assert.deepEqual(result.categories, {
      Offense: null,
      Defense: null,
      Physicals: null,
      Intangibles: null,
    });
    assert.ok(result.roles.every((r) => r.fit === null));
  }
  const external = {
    position: "C",
    observations: base,
    get ratings() {
      throw Error("private");
    },
    get potential() {
      throw Error("private");
    },
  };
  assert.deepEqual(externalFit(external, date), review(base));
  assert.deepEqual(externalFit({ position: "C", observations: base }, null).roles, []);
});
