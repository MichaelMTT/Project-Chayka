// J14: above the level a player will probably reach lies a ceiling that some of them reach.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "season"].map((n) => import(f + n + ".mts")),
    )),
  );
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

test("a new league has 3 to 4 points of room at 24 to 26, some at 27 and 28, and none after", async () => {
  const x = await load(),
    rooms = { young: [], late: [], old: [] };
  for (const seed of [1, 2, 3]) {
    const l = x.createLeague({ ...x.defaultConfig(), seed });
    for (const p of Object.values(l.players).filter((p) => p.status === "club")) {
      const age = x.ageOf(l, p),
        room = x.ceilingOf(l, p) - x.overall(p);
      assert.ok(room >= 0 && x.likely(l, p) <= x.ceilingOf(l, p));
      if (age >= 24 && age <= 26) rooms.young.push(room);
      else if (age === 27 || age === 28) rooms.late.push(room);
      else if (age >= 29 && p.position !== "G") rooms.old.push(room);
    }
  }
  const mid = median(rooms.young);
  assert.ok(mid >= 3 && mid <= 4, `median ${mid}`);
  const some = rooms.late.filter((r) => r > 0).length / rooms.late.length;
  assert.ok(some > 0.3 && some < 0.7, `${some} still have room at 27 and 28`);
  assert.ok(rooms.old.every((r) => r === 0));
});

test("about one in five reaches the ceiling he has at 24, and nobody grows past it", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 21 });
  l.players = {};
  for (let i = 0; i < 12; i++) x.makeClass(l, 2026);
  const club = l.clubs.find((c) => c.id !== l.user).id,
    // Goalies have good and bad years, and their ceiling moves along.
    all = Object.values(l.players).filter((p) => p.position !== "G");
  l.players = Object.fromEntries(all.map((p) => [p.id, p]));
  for (const p of all) Object.assign(p, { status: "minors", clubId: club });
  const at = new Map(),
    best = new Map();
  for (let y = 2026; y < 2038; y++) {
    l.season = y;
    l.date = x.seasonDates(y).open;
    for (const p of all) {
      const age = x.ageOf(l, p);
      if (age < 24) continue;
      // The review at 24 is the last that moves a ceiling.
      if (age === 25) at.set(p.id, x.ceilingOf(l, p));
      best.set(p.id, Math.max(best.get(p.id) ?? 0, x.overall(p)));
      if (age > 25 && age <= 28) assert.ok(x.ceilingOf(l, p) <= at.get(p.id), p.id);
    }
    for (const [date, share] of Object.entries(x.growthDays(y))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    x.reconsider(l);
  }
  const reach = all.filter((p) => best.get(p.id) >= at.get(p.id)).length / all.length;
  assert.ok(reach > 0.13 && reach < 0.28, `${reach} reach it`);
  assert.ok(
    all.every((p) => p.ceiling === undefined),
    "a settled ceiling is not kept in the save",
  );
});

test("a breakout after 24 moves the likely level and leaves the ceiling", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 4 });
  l.date = `${l.season}-09-10`;
  const some = Object.values(l.players).filter(
      (p) => p.status === "club" && p.position !== "G" && [25, 26].includes(x.ageOf(l, p)),
    ),
    before = new Map(some.map((p) => [p.id, [x.likely(l, p), x.ceilingOf(l, p)]]));
  x.reconsider(l);
  const broke = some.filter((p) => p.ceiling !== undefined);
  assert.ok(broke.length > 5);
  for (const p of broke) {
    const [level, top] = before.get(p.id);
    assert.ok(p.potential > level && p.potential <= top, `${level} to ${p.potential} of ${top}`);
    assert.equal(p.ceiling, top);
  }
});
