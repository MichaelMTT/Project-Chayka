const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    await import("../../src/renderer/sim/analytics/value.mts"),
    await import("../../src/renderer/sim/franchise/create.mts"),
    await import("../../src/renderer/sim/franchise/core.mts"),
    await import("../../src/renderer/sim/franchise/records.mts"),
    await import("../../src/renderer/sim/franchise/season.mts"),
    { ...(await import("../../scripts/quick.mjs")) },
  );
const line = (more) => ({
  season: 2026,
  playoffs: false,
  clubId: "a",
  gp: 40,
  w: 0,
  l: 0,
  otl: 0,
  so: 0,
  g: 0,
  a: 0,
  sog: 0,
  attempts: 0,
  xg: 0,
  toi: 40000,
  ppToi: 0,
  pkToi: 0,
  plusMinus: 0,
  hits: 0,
  blocks: 0,
  pim: 0,
  fow: 0,
  fol: 0,
  passes: 0,
  passesCompleted: 0,
  giveaways: 0,
  takeaways: 0,
  onFor: 0,
  onAgainst: 0,
  onXgFor: 30,
  onXgAgainst: 30,
  sa: 0,
  ga: 0,
  xga: 0,
  hdsa: 0,
  hdga: 0,
  ...more,
});
const league = (edit = {}) => {
  const players = {},
    stats = {};
  ["a", "b"].forEach((clubId) => {
    ["LW", "C", "RW", "LD", "RD", "G"].forEach((position) => {
      const id = clubId + position;
      players[id] = { id, position };
      stats[id] =
        position === "G"
          ? line({ clubId, toi: 144000, sa: 1200, ga: 110, xga: 110, onXgFor: 0, onXgAgainst: 0 })
          : line({ clubId, sog: 100, g: 10, xg: 10 });
      Object.assign(stats[id], edit[id]);
    });
  });
  return { players, stats };
};

test("average players are worth only their ice time", async () => {
  const { valuesOf } = await load(),
    l = league();
  for (const v of valuesOf(l.players, l.stats).values.values()) {
    for (const [k, x] of Object.entries(v.parts)) assert.ok(Math.abs(x) < 1e-9, v.id + " " + k);
    assert.ok(v.time > 0 && Math.abs(v.gar - v.time) < 1e-9);
  }
});
test("each part answers to its own numbers", async () => {
  const { valuesOf } = await load();
  const of = (edit, id) => {
    const l = league(edit);
    return valuesOf(l.players, l.stats).values.get(id).parts;
  };
  assert.ok(of({ aC: { onXgFor: 40 } }, "aC").offence > 0);
  assert.ok(of({ aC: { onXgAgainst: 20 } }, "aC").defence > 0);
  assert.ok(of({ aC: { g: 20 } }, "aC").finishing > 0);
  assert.ok(of({ aC: { pim: 60 } }, "aC").penalties < 0);
  assert.ok(of({ aC: { drawn: 60 } }, "aC").penalties > 0);
  assert.ok(of({ aG: { ga: 90 } }, "aG").goaltending > 0);
  assert.ok(of({ bG: { ga: 130 } }, "bG").goaltending < 0);
});
test("a small sample counts for less, and has more doubt for its size", async () => {
  const { valuesOf } = await load();
  const short = { gp: 4, toi: 4000, onXgFor: 5, onXgAgainst: 3, sog: 10, g: 3, xg: 1 };
  const long = { onXgFor: 50, onXgAgainst: 30, sog: 100, g: 30, xg: 10 };
  const [a, b] = [short, long].map((s) => {
    const l = league({ aC: s });
    return valuesOf(l.players, l.stats).values.get("aC");
  });
  assert.ok(a.parts.finishing / 2 < b.parts.finishing / 20 / 2);
  assert.ok(a.error / a.gar > b.error / b.gar);
});
test("no rating is read, and missing expected goals do not break it", async () => {
  const { valuesOf } = await load();
  const none = Object.fromEntries(
    ["aLW", "aC", "bG", "aG"].map((id) => [
      id,
      { xg: null, onXgFor: null, onXgAgainst: null, xga: null },
    ]),
  );
  // These players have no ratings at all.
  const l = league(none);
  for (const v of valuesOf(l.players, l.stats).values.values())
    assert.ok([v.gar, v.war, v.error, v.rate].every(Number.isFinite), v.id);
  assert.equal(valuesOf({}, {}).values.size, 0);
});
