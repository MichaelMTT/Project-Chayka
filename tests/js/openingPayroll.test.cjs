const test = require("node:test");
const assert = require("node:assert/strict");

// Exercise the offline contracts without requiring the optional art folder.
async function start() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "market", "office", "storage", "opening2026"].map(
        (name) => import("../../src/renderer/sim/franchise/" + name + ".mts"),
      ),
    )),
  );
  const teams = new Map();
  for (const [id, { club, ...data }] of x.opening) {
    if (!teams.has(club))
      teams.set(club, {
        look: { short: club },
        players: [],
        current: [],
      });
    teams.get(club).current.push({
      ...data,
      name: id,
      birth: id.slice(-10),
      number: 10,
      nation: "CAN",
    });
  }
  const config = { ...x.defaultConfig(), seed: 26, cap: 95_000_000, floor: 90_000_000 };
  return { x, l: x.createLeague(config, undefined, [...teams.values()]) };
}

test("opening differences belong to clubs and leave every published player charge intact", async () => {
  const { x, l } = await start();
  const matched = Object.values(l.players).filter((p) => p.contract?.openingHit);
  assert.equal(matched.length, 1306);
  for (const p of matched) assert.equal(p.contract.salary, x.opening.get(p.name).salary, p.name);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const differences = saved.clubs.map((club) => {
    const cap = x.payroll(saved, club.id);
    const raw = cap.active + cap.minors + cap.dead + cap.retained - cap.relief;
    assert.equal(cap.used, x.clamp(raw, l.config.floor, l.config.cap));
    assert.equal(cap.openingAdjustment, cap.used - raw);
    assert.equal(cap.floorShortfall, 0);
    assert.deepEqual(cap, x.payroll(l, club.id));
    return cap.openingAdjustment;
  });
  assert.ok(differences.some((n) => n < 0));
  assert.ok(differences.some((n) => n > 0));
});

test("opening balance stays fixed through roster moves and expires without changing cash", async () => {
  const { x, l } = await start();
  const club = l.clubs.find((c) => c.openingAdjustment < 0);
  l.user = club.id;
  const cap = x.payroll(l, l.user);
  const p = x.roster(l, l.user)[0];
  p.status = "minors";
  const after = x.payroll(l, l.user);
  assert.equal(after.space, cap.space + Math.min(x.hit(p), x.buried));
  assert.equal(after.openingAdjustment, cap.openingAdjustment);
  assert.equal(x.payroll({ ...l, phase: "Free agency" }, l.user).openingAdjustment, 0);
  const next = x.payroll({ ...l, season: l.season + 1 }, l.user);
  assert.equal(next.openingAdjustment, 0);
  assert.equal(next.used, after.used - after.openingAdjustment);
  const cash = x.forecast(l).out.players;
  delete club.openingAdjustment;
  assert.equal(x.forecast(l).out.players, cash);
  p.contract.salary += 1000;
  const previous = JSON.parse(JSON.stringify(l));
  previous.schema = 11;
  for (const c of previous.clubs) delete c.openingAdjustment;
  const old = x.checkLeague(previous);
  assert.equal(old.schema, 12);
  assert.equal(previous.schema, 11);
  assert.deepEqual(x.checkLeague(old), old);
  assert.equal(old.players[p.id].contract.salary, p.contract.salary);
  assert.equal(x.payroll(old, l.user).openingAdjustment, 0);
  club.openingAdjustment = 0.5;
  assert.throws(() => x.checkLeague(l));
});
