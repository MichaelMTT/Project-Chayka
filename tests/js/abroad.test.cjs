const test = require("node:test"),
  assert = require("node:assert/strict");
const modules = ["core", "create", "world", "market", "season", "abroad", "storage"];
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      modules.map((m) => import("../../src/renderer/sim/franchise/" + m + ".mts")),
    )),
  );
function setup(x, pos = "LD") {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 161,
  });
  const p = Object.values(l.players).find((q) => q.status === "pool" && q.position === pos);
  l.date = l.season + "-09-21";
  l.phase = "Training camp";
  Object.assign(p, {
    birth: l.season - 19 + "-03-17",
    status: "rights",
    clubId: l.user,
    drafted: { year: l.season, clubId: l.user, round: 2, overall: 10 },
  });
  p.world = [{ season: l.season - 1, team: x.teamOf(p), gp: 30, g: 3, a: 6 }];
  return { l, p };
}
const reload = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
test("one overseas season keeps rights and identity until a domestic signing", async () => {
  const x = await load(),
    { l, p } = setup(x);
  const before = JSON.stringify(l),
    team = x.offerAbroad(l, p);
  const n = x.placeAbroad(l, p.id, team),
    a = n.players[p.id];
  assert.equal(JSON.stringify(l), before);
  assert.equal(n.rng, l.rng);
  assert.equal(x.rightsUntil(n, a), x.rightsUntil(l, p));
  assert.equal(x.teamOf(a), team);
  assert.throws(() => x.placeAbroad(n, p.id, team));
  assert.throws(() => x.sign(n, a, "wrong", { salary: 1, years: 1 }));
  n.date = l.season + 1 + "-01-15";
  x.playWorld(n);
  const m = reload(x, n),
    b = m.players[p.id];
  assert.deepEqual(x.worldLines(m, b), x.worldLines(n, a));
  assert.ok(n.world.stats[p.id].gp > 0);
  assert.equal(n.world.stats[p.id].team, team);
  x.sign(m, b, l.user, { years: 3, salary: l.config.minimum });
  assert.equal(b.status, "minors");
  assert.equal(b.abroad, undefined);
  const signed = reload(x, m);
  signed.date = l.season + 1 + "-04-30";
  x.playWorld(signed);
  assert.deepEqual(signed.players[p.id].contract, b.contract);
  assert.deepEqual(x.worldLines(signed, signed.players[p.id]), x.worldLines(n, a));
  assert.equal(Object.keys(signed.players).length, Object.keys(l.players).length);
  assert.ok(x.worldTable(signed, x.alpine).every((t) => t.gp === 42));
});
test("renouncing rights keeps the goalie abroad until another team signs him", async () => {
  const x = await load(),
    { l, p } = setup(x, "G");
  const n = x.placeAbroad(l, p.id, x.offerAbroad(l, p)),
    a = n.players[p.id];
  x.release(a);
  assert.equal(a.clubId, null);
  assert.equal(a.status, "free");
  assert.ok(a.abroad);
  const m = reload(x, n);
  m.date = l.season + 1 + "-02-28";
  x.playWorld(m);
  assert.ok(m.world.stats[p.id].sa > 0);
  const other = m.clubs.find((c) => c.id !== l.user).id;
  x.sign(m, m.players[p.id], other, { salary: l.config.minimum, years: 1 });
  assert.equal(m.players[p.id].clubId, other);
  assert.equal(m.players[p.id].abroad, undefined);
  assert.equal(x.inWorld(m, m.players[p.id]), false);
});
test("placement rejects conflicting and unsupported saves and preserves unplaced careers", async () => {
  const x = await load(),
    { l, p } = setup(x);
  assert.equal(x.competitions(reload(x, l)).includes(x.alpine), false);
  const n = x.placeAbroad(l, p.id, x.offerAbroad(l, p));
  for (const bad of [null, { version: 2 }, { team: "Unknown" }, { season: l.season - 1 }]) {
    const broken = structuredClone(n),
      b = broken.players[p.id];
    b.abroad = bad === null ? null : { ...b.abroad, ...bad };
    assert.throws(() => reload(x, broken));
  }
  const b = n.players[p.id];
  b.contract = { salary: 1, years: 1 };
  assert.throws(() => reload(x, n));
  for (const patch of [
    { status: "club" },
    { clubId: "other" },
    { status: "free" },
    { status: "pool" },
    { status: "minors" },
    { contract: { years: 2 } },
  ]) {
    const copy = structuredClone(l);
    Object.assign(copy.players[p.id], patch);
    assert.equal(x.offerAbroad(copy, copy.players[p.id]), undefined);
  }
  l.date = l.season + "-10-15";
  assert.equal(x.offerAbroad(l, p), undefined);
});
test("training camp expires the agreement, archives production and keeps unexpired rights", async () => {
  const x = await load(),
    { l, p } = setup(x);
  const n = x.placeAbroad(l, p.id, x.offerAbroad(l, p));
  n.date = x.addDays(x.seasonDates(n.season).camp, -1);
  n.phase = "Free agency";
  n.affiliate.schedule = [];
  n.history = [{ year: n.season, awards: [], standings: n.clubs.map((c) => ({ clubId: c.id })) }];
  x.playWorld(n);
  const before = x.worldLines(n, n.players[p.id]);
  const { league: m } = await x.advance(n, { info: { id: "none", name: "None" } }, "day");
  const a = m.players[p.id];
  assert.equal(a.abroad, undefined);
  assert.equal(a.status, "rights");
  assert.equal(a.clubId, l.user);
  assert.equal(x.teamOf(a), x.teamOf(p));
  assert.deepEqual(x.worldLines(m, a), before);
});
test("a rights trade follows the player, and schedules remain deterministic across a reload", async () => {
  const x = await load(),
    { l, p } = setup(x);
  const n = x.placeAbroad(l, p.id, x.offerAbroad(l, p));
  const team = n.players[p.id].abroad.team;
  const other = l.clubs.find((c) => c.id !== l.user).id;
  const deal = {
    id: "rights",
    date: n.date,
    clubs: [l.user, other],
    players: [[p.id], []],
    picks: [[], []],
  };
  const m = x.trade(n, deal, false);
  const a = m.players[p.id];
  assert.equal(a.clubId, other);
  assert.equal(a.abroad.team, team);
  assert.throws(() => x.sign(m, a, m.user, { years: 3, salary: m.config.minimum }));
  const copy = reload(x, m);
  copy.date = m.date = l.season + "-12-03";
  x.playWorld(copy);
  x.playWorld(m);
  assert.deepEqual(copy.world, m.world);
  assert.equal(m.rng, copy.rng);
  const wrong = structuredClone(m);
  wrong.world.stats[p.id].team = "Another";
  assert.throws(() => reload(x, wrong));
  x.sign(m, a, other, { years: 3, salary: m.config.minimum });
  assert.equal(a.status, "minors");
});
