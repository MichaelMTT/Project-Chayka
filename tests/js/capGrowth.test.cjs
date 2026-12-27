// M23: the cap moves differently each year and in each career, with a forecast in January.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "salaryCap", "scale", "season"].map(
        (n) => import(`../../src/renderer/sim/franchise/${n}.mts`),
      ),
    )),
  );
const league = (x, more) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3, ...more });
const years = Array.from({ length: 30 }, (_, i) => 2026 + i);

test("thirty seasons differ by seed, and most years grow by 2 to 7%", async () => {
  const x = await load();
  const path = (seed) => years.map((y) => x.capChange({ ...x.defaultConfig(), seed }, y));
  assert.notDeepEqual(path(1), path(2));
  assert.deepEqual(path(1), path(1));
  const all = Array.from({ length: 200 }, (_, i) => path(i + 1)).flat();
  const share = (f) => all.filter(f).length / all.length;
  assert.ok(Math.abs(share((v) => v >= 2 && v <= 7) - 0.8) < 0.03);
  assert.ok(Math.abs(share((v) => v === 0) - 0.1) < 0.02);
  assert.ok(share((v) => v < 0) < 0.07 && share((v) => v > 7) < 0.07);
  assert.ok(all.every((v) => v >= -4 && v <= 11));
  assert.ok(Math.abs(all.reduce((a, b) => a + b, 0) / all.length - 4) < 0.2);
});
test("a career without the setting keeps the same growth every year", async () => {
  const x = await load();
  for (const y of years) assert.equal(x.capChange({ seed: y, capGrowth: 4 }, y), 4);
  const l = league(x, { capPath: undefined });
  x.raiseCap(l);
  assert.deepEqual(
    [l.config.cap, l.config.floor, l.config.minimum],
    [108_200_000, 80_000_000, 885_000],
  );
});
test("the forecast comes on January 15, and the cap can still turn out different", async () => {
  const x = await load();
  let wrong = 0,
    close = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const config = { ...x.defaultConfig(), seed };
    const at = (date, phase = "Regular season") =>
      x.capForecast({ config, season: 2026, date, phase });
    assert.equal(at("2027-01-14"), null);
    assert.equal(at("2027-06-26", "Draft"), null);
    const gap = Math.abs(at("2027-01-15") - x.capAfter(config, x.capChange(config, 2026)));
    wrong += Number(gap > 3e6);
    close += Number(gap < 2e6);
  }
  assert.ok(wrong >= 3 && close > 160, `${wrong} wrong and ${close} close`);
});
test("a falling cap leaves the minimum salary alone", async () => {
  const x = await load();
  const seed = years.find((s) => x.capChange({ ...x.defaultConfig(), seed: s }, 2026) < 0);
  const l = league(x, { seed }),
    before = { ...l.config };
  x.raiseCap(l);
  assert.ok(l.config.cap < before.cap && l.config.floor < before.floor);
  assert.equal(l.config.minimum, before.minimum);
  assert.match(l.news[0].body, /less than now/);
});
test("a club over the cap keeps its star and drops others", async () => {
  const x = await load();
  const l = league(x);
  const id = l.clubs.find((c) => c.id !== l.user).id;
  const star = x.roster(l, id).sort((a, b) => x.quality(b) - x.quality(a))[0];
  const all = Object.keys(star.ratings);
  for (const k of all) if (k !== "goaltending" || star.position === "G") star.ratings[k] = 96;
  assert.ok(x.quality(star) >= x.rated.leading);
  // More above his price than anyone else at the club, and the club has no room
  star.contract.salary = Math.round(x.worth(x.quality(star), l.config) * 1.3);
  l.config.cap = x.payroll(l, id).used - 2_000_000;
  const gone = [];
  x.fitCap(l, id, (p) => {
    gone.push(p.id);
    p.clubId = null;
    p.status = "free";
    p.contract = null;
  });
  assert.ok(gone.length && !gone.includes(star.id));
  assert.ok(x.payroll(l, id).space >= 0);
});
