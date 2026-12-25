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
/** Forty draft classes in one league, all with a club */
const classes = (x, seed) => {
  const l = x.createLeague({ ...x.defaultConfig(), seed });
  l.players = {};
  for (let i = 0; i < 40; i++) x.makeClass(l, 2026);
  const others = l.clubs.filter((c) => c.id !== l.user);
  Object.values(l.players).forEach((p, i) =>
    Object.assign(p, { status: "minors", clubId: others[i % others.length].id }),
  );
  return l;
};

test("draft classes bring enough future stars to replace those who retire", async () => {
  const x = await load(),
    l = classes(x, 11);
  const all = Object.values(l.players),
    stars = new Set();
  for (let y = 2026; y <= 2037; y++) {
    l.season = y;
    for (const [date, share] of Object.entries(x.growthDays(y))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    x.reconsider(l);
    for (const p of all) if (x.overall(p) >= 90) stars.add(p.id);
  }
  // A star stays about seven seasons, and a league holds about 50 of them.
  const each = stars.size / 40;
  assert.ok(each > 5.5 && each < 9.5, `${each} for each class`);
});
test("a class has a few high ceilings and many ordinary ones", async () => {
  const x = await load(),
    l = classes(x, 12);
  const share = (n) => Object.values(l.players).filter((p) => p.potential >= n).length / 40;
  assert.ok(share(90) > 9 && share(90) < 18, `${share(90)} at 90`);
  assert.ok(share(85) > 15 && share(85) < 32, `${share(85)} at 85`);
  assert.ok(share(75) < 100, `${share(75)} at 75`);
});
