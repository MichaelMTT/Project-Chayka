// J30: every other club has an invented general manager whose style says how the club already trades.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "agents", "rivals"].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 3) => x.createLeague({ ...x.defaultConfig(), seed });
const all = (x, l) => l.clubs.map((c) => x.rivalOf(l, c.id));

test("every club but yours has a manager with a name of their own, the same each time", async () => {
  const x = await load();
  for (const seed of [1, 2, 3]) {
    const l = league(x, seed),
      before = JSON.stringify(l),
      list = all(x, l);
    assert.equal(x.rivalOf(l, l.user), null);
    assert.equal(x.rivalOf(l, "nobody"), null);
    const names = list.filter(Boolean).map((r) => r.name);
    assert.equal(names.length, l.clubs.length - 1);
    assert.equal(new Set([...names, ...x.agentsOf(l).map((a) => a.name)]).size, names.length + 40);
    assert.deepEqual(all(x, structuredClone(l)), list);
    assert.equal(JSON.stringify(l), before, "nothing is saved");
  }
  assert.notDeepEqual(all(x, league(x, 1)), all(x, league(x, 2)));
});
test("when you run another club, your old one gets a manager and the others stay", async () => {
  const x = await load(),
    l = league(x),
    old = l.user,
    before = all(x, l);
  l.user = l.clubs.find((c) => c.id !== old).id;
  assert.ok(x.rivalOf(l, old).name);
  assert.equal(x.rivalOf(l, l.user), null);
  for (const r of before) if (r && r.clubId !== l.user) assert.deepEqual(x.rivalOf(l, r.clubId), r);
});
test("the style agrees with what the club pays for picks and proven players", async () => {
  const x = await load(),
    count = { young: 0, proven: 0, none: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const l = league(x, seed),
      table = x.standing(l),
      pick = l.picks.find((k) => k.round === 1),
      veteran = Object.values(l.players).find(
        (p) => p.status === "club" && x.ageOf(l, p) === 29 && x.overall(p) >= 84,
      );
    veteran.clubId = null;
    for (const c of l.clubs) c.plan = "Building";
    const worth = { young: [], proven: [], none: [] };
    for (const r of all(x, l))
      if (r) {
        count[r.leaning]++;
        worth[r.leaning].push([
          x.pickValue(l, pick, r.clubId, table),
          x.playerValue(l, veteran, r.clubId),
        ]);
      }
    const each = (k, i) => worth[k].map((w) => w[i]);
    assert.ok(Math.min(...each("young", 0)) > Math.max(...each("none", 0)));
    assert.ok(Math.min(...each("none", 0)) > Math.max(...each("proven", 0)));
    assert.ok(Math.min(...each("proven", 1)) > Math.max(...each("young", 1)));
  }
  for (const [k, n] of Object.entries(count)) assert.ok(n > 35, `${k}: ${n} of 186`);
});
test("without club preferences no manager claims to have one", async () => {
  const x = await load(),
    l = league(x);
  l.config.clubIdentity = false;
  assert.ok(all(x, l).every((r) => !r || r.leaning === "none"));
});
test("the history counts your trades with that club only", async () => {
  const x = await load(),
    l = league(x),
    [a, b, c] = l.clubs.filter((k) => k.id !== l.user).map((k) => k.id);
  assert.deepEqual(x.tradesWith(l, a), []);
  l.pastTrades = [a, b, a].map((id, i) => ({ id: "t" + i, clubs: [l.user, id] }));
  assert.deepEqual(
    x.tradesWith(l, a).map((t) => t.id),
    ["t0", "t2"],
  );
  assert.equal(x.tradesWith(l, b).length, 1);
  assert.equal(x.tradesWith(l, c).length, 0);
});
