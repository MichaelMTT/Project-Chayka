const test = require("node:test"),
  assert = require("node:assert/strict");
const player = { playerId: 12, name: "Sam", bio: { birth: "2000-05-06" } };
const career = () => ({
  slot: "BeAGM0",
  controlledTeam: 24,
  players: [player],
});
const storage = () => {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
};
const legacy = (d) =>
  JSON.stringify(["blue-watch-v1", d.slot, d.controlledTeam]);
test("same team and slot reproduce legacy collision, v2 needs explicit selection", async () => {
  const a = career(),
    b = career(),
    s = storage();
  assert.equal(legacy(a), legacy(b));
  const { lists, identity } = await import("../../src/renderer/models/watchlists.mts");
  const old = JSON.stringify([identity(player)]);
  s.setItem(legacy(a), old);
  assert.equal(lists(s, b).active, undefined);
  assert.throws(() => lists(s, b).create("No", true, false));
  lists(s, a).create("Original", true, true);
  assert.equal(lists(s, a).members.length, 1);
  assert.equal(lists(s, b).members.length, 0);
  lists(s, b).create("Replacement");
  lists(s, b).rename("Blues");
  assert.deepEqual(lists(s, b).members, []);
  assert.equal(lists(s, a).members.length, 1);
  assert.equal(s.getItem(legacy(a)), old);
  assert.throws(() => lists(s, b).rename("Original"));
});
test("switch, reopen, move slots, change teams, preserve unresolved players", async () => {
  const { lists } = await import("../../src/renderer/models/watchlists.mts");
  const a = career(),
    s = storage();
  lists(s, a).create("Road");
  lists(s, a).toggle(player);
  const b = { ...career(), slot: "BeAGM1", controlledTeam: 2, players: [] };
  const id = lists(s, a).active.id;
  assert.equal(lists(s, b).active, undefined);
  lists(s, b).select(id);
  assert.equal(lists(s, b).missing, 1);
  const q = { ...player, playerId: 33 };
  b.players = [q];
  lists(s, b).toggle(q);
  assert.equal(lists(s, a).missing, 1);
  lists(s, b).create("Second");
  assert.equal(lists(s, b).members.length, 0);
  lists(s, b).select(id);
  lists(s, b).toggle(q);
  assert.equal(lists(s, a).members.length, 1);
  lists(s, a).toggle(player);
  assert.equal(lists(s, b).missing, 0);
});
test("identity, ambiguous matches and corrupt or stale storage", async () => {
  const { lists, identity, storeKey } = await import("../../src/renderer/models/watchlists.mts");
  const a = career(),
    s = storage();
  assert.equal(identity(player), identity({ ...player, name: "Other" }));
  for (const change of [{ playerId: 3 }, { bio: { birth: "2001-01-01" } }])
    assert.notEqual(identity(player), identity({ ...player, ...change }));
  const generated = { ...player, playerId: 0 };
  assert.notEqual(
    identity(generated),
    identity({ ...generated, name: "Other" }),
  );
  lists(s, a).create("One");
  lists(s, a).toggle(player);
  const duplicate = { ...a, players: [player, player] };
  lists(s, duplicate).select(lists(s, a).active.id);
  assert.equal(lists(s, duplicate).missing, 1);
  assert.throws(() => lists(s, duplicate).toggle(player));
  const stale = lists(s, a);
  lists(s, a).rename("Two");
  assert.throws(() => stale.toggle(player));
  s.setItem(storeKey, "{");
  assert.throws(() => lists(s, a));
  assert.equal(s.getItem(storeKey), "{");
  s.setItem(storeKey, "[]");
  s.setItem(legacy(a), '["junk"]');
  assert.equal(lists(s, a).legacyBroken, true);
  assert.throws(() => lists(s, a).create("Invalid", true, true));
});
