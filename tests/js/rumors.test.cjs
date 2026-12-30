// A rumor is rare, true on its day, has an end, and leaves the career's random numbers alone.
const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "morale", "rumors", "season", "social", "alerts", "storage"].map(
        (n) => import(`${sim}${n}.mts`),
      ),
    )),
  );
/** A league some weeks into a season, where one star's club has let its coach go */
async function winter(x) {
  const { quickEngine } = await import("../../scripts/quick.mjs");
  let l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
  for (let i = 0; i < 9; i++) {
    l = (await x.advance(l, quickEngine, "week")).league;
    if (x.blocker(l)) l = x.assistantRoster(l);
  }
  delete l.rumors;
  return l;
}
const mondays = (x, l) => {
  const end = x.seasonDates(l.season).deadline,
    out = [];
  for (let d = x.addDays(x.lastMonday(l.date), 7); d < end; d = x.addDays(d, 7)) out.push(d);
  return out;
};

test("rumors are weeks apart, true, and draw nothing from the career", async () => {
  const x = await load(),
    base = await winter(x);
  let told = 0,
    weeks = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const l = structuredClone(base);
    l.config.seed = seed;
    const { rng } = l;
    for (const date of mondays(x, l)) {
      l.date = date;
      weeks++;
      const before = l.rumors?.length ?? 0,
        listed = new Set(x.tradeBlock(l).map((b) => b.p.id));
      x.whisper(l);
      if ((l.rumors?.length ?? 0) === before) continue;
      told++;
      const r = l.rumors.at(-1),
        p = l.players[r.playerId];
      assert.equal(p.clubId, r.clubId);
      assert.ok(!p.request);
      assert.ok(!listed.has(p.id), "it is not on the block already");
      if (r.kind === "shopped") {
        assert.notEqual(r.clubId, l.user);
        assert.ok(x.isShopped(l, p) && x.availableForTrade(l, p));
      } else assert.ok(x.moraleOf(p) < x.rumorRules.unhappy);
      if (before) assert.ok(x.daysBetween(l.rumors.at(-2).date, r.date) >= x.rumorRules.gap);
      assert.ok(x.feed(l).some((q) => q.rumour && q.playerId === p.id));
    }
    assert.equal(l.rng, rng);
    const ids = (l.rumors ?? []).map((r) => r.playerId);
    assert.equal(new Set(ids).size, ids.length, "nobody is talked about twice");
  }
  assert.ok(told > 10, `${told} rumors`);
  assert.ok(told / weeks < 0.25, `${told} rumors in ${weeks} weeks`);
});
test("a rumor ends with a trade, a request or silence, and only an open one moves the price", async () => {
  const x = await load(),
    l = await winter(x);
  const club = l.clubs.find((c) => c.id !== l.user),
    p = x.roster(l, club.id)[0];
  delete p.request;
  const usual = x.playerValue(l, p, club.id),
    others = x.playerValue(l, p, l.user);
  const today = l.date;
  l.date = x.lastMonday(l.date);
  const fresh = () => ({
    playerId: p.id,
    clubId: club.id,
    date: x.addDays(l.date, -14),
    kind: "shopped",
    why: "The club is rebuilding",
  });
  l.rumors = [fresh()];
  assert.ok(Math.abs(x.playerValue(l, p, club.id) / usual - x.rumorRules.price) < 1e-9);
  assert.equal(x.playerValue(l, p, l.user), others, "only the club that sells asks for less");
  assert.ok(x.alertsOf({ ...l, rumors: undefined }, l).some((a) => a.title.includes(p.name)));
  assert.deepEqual(
    x.checkLeague(JSON.parse(JSON.stringify({ ...l, date: today }))).rumors,
    l.rumors,
  );

  p.request = { date: l.date, reason: "The club is losing" };
  x.whisper(l);
  assert.equal(l.rumors[0].end.how, "asked");
  assert.ok(x.feed(l).some((q) => q.id.startsWith("told-") && q.text.includes(p.name)));
  delete p.request;
  assert.equal(x.playerValue(l, p, club.id), usual);

  l.rumors = [fresh()];
  p.clubId = l.user;
  assert.ok(!x.isShopped(l, p), "the new club does not shop the player");
  x.whisper(l);
  assert.deepEqual(l.rumors[0].end, { date: l.date, how: "traded", to: l.user });

  p.clubId = club.id;
  l.rumors = [{ ...fresh(), date: x.addDays(l.date, -50) }];
  x.whisper(l);
  assert.equal(l.rumors[0].end.how, "over");
});
