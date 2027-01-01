const test = require("node:test");
const assert = require("node:assert/strict");
const { routes, syntheticProbe } = require("../../scripts/skillMechanisms.mjs");
const { catalogue } = require("../../scripts/skillCatalogue.mjs");
test("42 skill decisions stay exhaustive, single-purpose and separated by position", () => {
  assert.equal(routes.length, 42);
  assert.deepEqual(
    routes.map((r) => r.id),
    catalogue.entries.map((r) => r.id),
  );
  const match = routes.filter((r) => r.target);
  assert.equal(match.length, 35);
  assert.equal(new Set(match.map((r) => r.target)).size, 35);
  assert.deepEqual(
    routes
      .filter((r) => !r.target)
      .map((r) => r.lane)
      .sort(),
    ["benchmark", "development", "development", "morale", "morale", "scouting", "scouting"],
  );
  for (const r of routes) {
    const change = { id: r.id, origin: "synthetic", delta: 1 };
    if (r.target) assert.ok(r.overlap && r.opportunity);
    const hits = match.map((e) => syntheticProbe(change, e)).filter(Boolean);
    assert.deepEqual(hits, r.target ? [{ target: r.target, delta: 1 }] : []);
    assert.equal(
      syntheticProbe(change, { ...r, scope: r.scope === "skater" ? "goalie" : "skater" }),
      null,
    );
  }
});
test("no proxy, public estimate, role, aggregate, or ability can stack on a synthetic probe", () => {
  const event = routes.find((r) => r.id === "skater.wristPower");
  const change = { id: event.id, origin: "synthetic", delta: -1 };
  for (const origin of ["prior", "direct", "context", "unsupported", "viewer", null])
    assert.equal(syntheticProbe({ ...change, origin }, event), null);
  for (const key of ["overall", "fit", "potential", "ability", "category", "morale", "ratings"]) {
    assert.equal(syntheticProbe({ ...change, [key]: 99 }, event), null);
    assert.equal(syntheticProbe({ ...change, id: key }, event), null);
  }
  for (const opportunity of ["snap puck release", "slap puck release", "One-timer", null])
    assert.equal(syntheticProbe(change, { ...event, opportunity }), null);
  assert.equal(syntheticProbe(change, event).delta, -1);
});
