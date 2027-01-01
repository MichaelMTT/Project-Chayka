const test = require("node:test");
const assert = require("node:assert/strict");
const {
  catalogue,
  version,
  validateCatalogue,
  reviewSample,
} = require("../../scripts/skillCatalogue.mjs");
const { viewerFit } = require("../../scripts/roleFitPilot.mjs");
test("v1 keeps distinct skater and goalie mechanisms and all four sections", () => {
  assert.equal(version, "1.0.0");
  assert.ok(validateCatalogue(JSON.parse(JSON.stringify(catalogue))));
  for (const [scope, n] of [
    ["skater", 27],
    ["goalie", 15],
  ]) {
    const rows = catalogue.entries.filter((row) => row.scope === scope);
    assert.equal(rows.length, n);
    assert.deepEqual(
      [...new Set(rows.map((r) => r.category))],
      ["Offense", "Defense", "Physicals", "Intangibles"],
    );
    for (const r of rows) {
      assert.match(r.id, new RegExp("^" + scope + "[.][a-z][a-zA-Z]+$"));
      assert.ok(r.mechanism && r.source && r.units && r.sample && r.uncertainty);
      assert.equal(r.missing, "unknown");
      assert.ok(Number.isSafeInteger(r.minimum) && r.minimum > 0);
    }
  }
});
test("reject missing, duplicate, reclassified, cross-position and enriched definitions", () => {
  for (const change of [
    (c) => (c.version = "2"),
    (c) => c.entries.pop(),
    (c) => (c.entries[0] = c.entries[1]),
    (c) => (c.entries[0].scope = "goalie"),
    (c) => (c.entries[0].evidence = "direct"),
    (c) => delete c.entries[1].units,
    (c) => (c.entries[1].potential = 99),
    (c) => (c.entries[1].minimum = 0),
    (c) => (c.entries[1].roleWeight = 1),
    (c) => (c.entries[1].country = "CA"),
  ]) {
    const c = structuredClone(catalogue);
    change(c);
    assert.equal(validateCatalogue(c), false);
  }
});
test("workload can permit research only for named performance measures", () => {
  const permitted = [];
  for (const row of catalogue.entries) {
    const input = { ...row, version, count: row.minimum };
    for (const patch of [
      { count: row.minimum - 1 },
      { count: null },
      { count: NaN },
      { count: 1.5 + row.minimum },
      { source: "unverified" },
      { scope: "other" },
      { version: "future" },
      { sample: "games" },
      { units: "grade" },
    ])
      assert.equal(reviewSample({ ...input, ...patch }), null);
    if (row.evidence === "unsupported") {
      assert.equal(reviewSample({ ...input, count: 1e7 }), null);
      continue;
    }
    permitted.push(row.id);
    assert.deepEqual(reviewSample(input), { evidence: row.evidence, uncertainty: row.uncertainty });
  }
  assert.deepEqual(permitted, [
    "skater.shotVolume",
    "skater.primaryDistribution",
    "skater.faceoffs",
    "goalie.stopping",
  ]);
});
test("role fit width follows synthetic evidence, volume and save samples cannot fill role inputs", () => {
  const date = "2026-10-01";
  const fits = (shooting, passing, width) =>
    viewerFit(
      "LW",
      Object.entries({ shooting, passing, puck: 70, skating: 70 }).map(([skill, n]) => ({
        skill,
        date,
        visible: true,
        low: n - width,
        high: n + width,
      })),
      date,
    ).roles;
  const narrow = fits(85, 55, 2),
    wide = fits(85, 55, 12);
  assert.equal(narrow[0].name, "Sniper");
  assert.equal(fits(55, 85, 2)[0].name, "Playmaker");
  assert.ok(wide[0].fit.low < narrow[0].fit.low && wide[0].fit.high > narrow[0].fit.high);
  for (const position of ["G", "C", "RD"]) {
    const sample = catalogue.entries.map((row) => ({
      skill: row.id,
      date,
      visible: true,
      low: 90,
      high: 91,
    }));
    assert.ok(viewerFit(position, sample, date).roles.every((r) => r.fit === null));
  }
});
