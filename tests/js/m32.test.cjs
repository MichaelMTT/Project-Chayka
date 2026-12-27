const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["art", "create", "market", "core", "storage", "lines", "opening2026"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );

test("AHL and NHL opening data cover all 32 clubs and use the actual position on the wing", async () => {
  const x = await load();
  const teams = new Map();
  for (const [id, facts] of x.opening) {
    const { club, ...data } = facts;
    const t = teams.get(club) ?? {
      look: {
        city: club,
        nickname: "Test",
        short: club,
        field: "#111111",
        trim: "#ffffff",
        division: "East",
      },
      players: [],
      current: [],
    };
    t.current.push({ ...data, name: id, birth: id.slice(-10), number: 10, nation: "CAN" });
    teams.set(club, t);
  }
  assert.equal(teams.size, 32);
  const l = x.createLeague({ ...x.defaultConfig(), seed: 32 }, undefined, [...teams.values()]);
  const players = Object.values(l.players);
  const hits = players.filter((p) => p.contract?.openingHit);
  assert.equal(hits.length, 1306);
  for (const p of hits) {
    const fact = x.opening.get(p.name);
    assert.equal(x.clubOf(l, p.clubId).short, fact.club);
    assert.equal(p.contract.years, fact.years);
    assert.equal(p.contract.openingHit, fact.salary);
  }
  for (const c of l.clubs) {
    const cap = x.payroll(l, c.id);
    assert.ok(cap.space >= 0 && cap.used >= l.config.floor && cap.contracts <= 50);
    const affiliate = x.roster(l, c.id, "minors");
    assert.ok(affiliate.length >= 20);
    for (const [kind, min] of [
      ["F", 12],
      ["D", 6],
      ["G", 2],
    ])
      assert.ok(
        affiliate.filter((p) => x.kindOf(p) === kind).length >= min,
        c.short + " lacks " + kind,
      );
    assert.ok(c.lines);
    if (["CAR", "COL", "EDM"].includes(c.short)) assert.equal(c.plan, "Contending");
  }
  const p = hits.find((p) => p.position === "C" && p.alternate?.endsWith("W"));
  assert.equal(x.fit(p, p.alternate), x.overallAs(p.ratings, p.alternate));
  x.checkLeague(JSON.parse(JSON.stringify(l)));
});

test("a front office has a stable preference and protects young core players even in a rebuild", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 32 });
  const sorted = l.clubs
    .filter((c) => c.id !== l.user)
    .sort((a, b) => x.youthBias(l, a.id) - x.youthBias(l, b.id));
  const vets = sorted[0],
    youth = sorted.at(-1);
  vets.plan = youth.plan = "Rebuilding";
  const p = x.roster(l, sorted[1].id).sort((a, b) => x.overall(b) - x.overall(a))[0];
  p.birth = "2005-01-01";
  p.potential = 94;
  assert.equal(x.availableForTrade(l, p), false);
  assert.ok(x.playerValue(l, p, youth.id) > x.playerValue(l, p, vets.id));
  assert.ok(x.pickValue(l, l.picks[0], youth.id) > x.pickValue(l, l.picks[0], vets.id));
  p.birth = "1997-01-01";
  assert.ok(x.playerValue(l, p, youth.id) < x.playerValue(l, p, vets.id));
  const copy = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(x.youthBias(l, vets.id), x.youthBias(copy, vets.id));
  const block = x.tradeBlock(l);
  assert.ok(new Set(block.map((v) => v.p.clubId)).size > 10);
  for (const c of sorted) assert.ok(block.filter((v) => v.p.clubId === c.id).length <= 3);
});

test("schema 6 careers keep their trade rules and reject invalid new data", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 33 });
  l.schema = 6;
  delete l.config.clubIdentity;
  const p = x.roster(l, l.clubs[1].id).find((q) => x.overall(q) < 85);
  p.birth = "2005-01-01";
  p.potential = 94;
  const n = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(n.config.clubIdentity, false);
  assert.equal(x.youthBias(n, p.clubId), 0);
  assert.equal(x.availableForTrade(n, n.players[p.id]), true);
  assert.deepEqual(x.checkLeague(structuredClone(n)), n);
  n.players[p.id].alternate = "G";
  assert.throws(() => x.checkLeague(n));
  delete n.players[p.id].alternate;
  n.players[p.id].contract.openingHit = -1;
  assert.throws(() => x.checkLeague(n));
});
test("camp counts a successful claim before awarding another player to the same club", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 1 });
  const team = l.clubs[1].id;
  const first = x.roster(l, team)[0];
  first.status = "minors";
  const players = x.roster(l, l.user).slice(0, 2);
  l.config.cap *= 2;
  l.waivers = players.map((p) => ({
    playerId: p.id,
    clubId: l.user,
    date: "2026-09-01",
    claims: [team],
  }));
  x.settleWaivers(l, [team]);
  assert.equal(x.payroll(l, team).count, 23);
  assert.equal(players.filter((p) => p.clubId === team).length, 1);
});
