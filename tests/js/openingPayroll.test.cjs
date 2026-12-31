const test = require("node:test");
const assert = require("node:assert/strict");

// Exercise the offline contracts without requiring the optional art folder.
async function start() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "market", "office", "storage", "season", "opening2026"].map(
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
  for (const p of matched) assert.equal(x.hit(p), x.opening.get(p.name).salary, p.name);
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
  assert.equal(old.schema, 17);
  assert.equal(previous.schema, 11);
  assert.deepEqual(x.checkLeague(old), old);
  assert.equal(old.players[p.id].contract.salary, p.contract.salary);
  assert.equal(x.payroll(old, l.user).openingAdjustment, 0);
  club.openingAdjustment = 0.5;
  assert.throws(() => x.checkLeague(l));
});

test("opening retention follows the contract through a trade and ends in July", async () => {
  const { x, l } = await start();
  const id = (short) => l.clubs.find((c) => c.short === short).id;
  const pit = id("PIT"),
    vgk = id("VGK");
  const p = Object.values(l.players).find((q) => q.name === "11521-1997-08-24");
  assert.equal(p.clubId, vgk);
  assert.equal(p.contract.salary, 1_000_000);
  assert.equal(p.contract.openingHit, 500_000);
  assert.equal(x.hit(p), 500_000);
  assert.equal(x.payroll(l, pit).retained, 500_000);
  assert.deepEqual(x.keptBy(l, pit), [{ playerId: p.id, clubId: pit, amount: 500_000, years: 1 }]);
  const reload = (league) => x.checkLeague(JSON.parse(JSON.stringify(league)));
  const old = structuredClone(l);
  old.players[p.id].contract.salary = 500_000;
  delete old.players[p.id].contract.retained;
  const saved = reload(old);
  assert.equal(x.keptBy(saved, pit).length, 0);
  for (const c of l.clubs) {
    const delta = c.id === pit ? 500_000 : 0;
    assert.equal(x.payroll(l, c.id).used - x.payroll(saved, c.id).used, delta, c.short);
    assert.equal(x.committed(l, c.id, 1), x.committed(saved, c.id, 1));
    if (c.id === pit || c.id === vgk) {
      assert.equal(
        x.forecast({ ...l, user: c.id }).out.players -
          x.forecast({ ...saved, user: c.id }).out.players,
        delta,
      );
    }
  }
  l.user = vgk;
  const target = Object.values(l.players).find(
    (q) =>
      q.clubId &&
      ![pit, vgk].includes(q.clubId) &&
      q.status === "club" &&
      q.position === p.position &&
      x.hit(q) === 850_000,
  );
  // Match the net cost on both sides without displacing the existing payer.
  assert.ok(target);
  const moved = reload(
    x.trade(
      l,
      {
        id: "swap",
        date: l.date,
        clubs: [vgk, target.clubId],
        players: [[p.id], [target.id]],
        picks: [[], []],
        retain: { [target.id]: 350_000 / 850_000 },
      },
      false,
    ),
  );
  assert.equal(moved.players[p.id].clubId, target.clubId);
  assert.equal(x.hit(moved.players[p.id]), 500_000);
  assert.deepEqual(x.keptBy(moved, pit), x.keptBy(l, pit));
  assert.equal(x.payroll(moved, target.clubId).retained, 350_000);
  moved.phase = "Draft";
  moved.date = "2027-06-30";
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const july = reload((await x.advance(moved, quickEngine, "day")).league);
  assert.equal(july.date, "2027-07-01");
  assert.equal(x.keptBy(july, pit).length, 0);
  assert.equal(x.payroll(july, pit).retained, 0);
});
