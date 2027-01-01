const test = require("node:test"),
  assert = require("node:assert/strict");
const { inventory } = require("../../scripts/skillInventory238.mjs");
const { catalogue } = require("../../scripts/skillCatalogue.mjs");
const { compile } = require("../../scripts/skillVector238.mts");
const { setupOf } = require("../../scripts/realism-moments-169.mjs");
const { trace } = require("../../scripts/goalieRoutes238.mjs");
test("every catalogue item has exactly one disposition and only vector inputs compile", () => {
  const s = setupOf("base", 871000),
    seen = [];
  for (const [status, groups] of Object.entries(inventory))
    for (const [scope, keys] of Object.entries(groups))
      for (const key of keys) {
        const id = scope + "." + key;
        seen.push(id);
        const player = s.teams[0].players.find(
          (p) => (p.position === "G") === (scope === "goalie"),
        ).id;
        const input = () =>
          compile(s, { version: 2, players: [{ player, skills: { [id]: { kind: "unknown" } } }] });
        if (status === "vector") assert.equal(input()(player, id), undefined);
        else assert.throws(input);
      }
  assert.equal(seen.length, 42);
  assert.deepEqual(seen.sort(), catalogue.entries.map((r) => r.id).sort());
});
test("stock goalie routes retain the game fingerprint and separate completed from interrupted traversals", () => {
  const rows = trace(setupOf("base", 871000));
  assert.ok(rows.some((e) => e.shot));
  assert.ok(rows.some((e) => e.reason === "arrived"));
  assert.ok(rows.some((e) => e.reason === "retargeted"));
  const ends = [0, 0];
  for (const e of rows) {
    assert.ok(e.start >= ends[e.side]);
    assert.ok(e.initial >= 2 && e.ticks >= 0 && Number.isFinite(e.peak));
    if (e.reason === "arrived") assert.ok(e.ticks > 0);
    ends[e.side] = e.start + e.ticks;
  }
});
