const test = require("node:test");
const assert = require("node:assert/strict");
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "storage"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 26,
  });
  const b = l.clubs.find((c) => c.id !== l.user);
  const d = { id: "test", date: l.date, clubs: [l.user, b.id], players: [[], []], picks: [[], []] };
  return { x, l, b, d };
}

test("A group of replacement players cannot buy a second or a veteran star", async () => {
  const { x, l, b, d } = await setup();
  l.config.floor = 0;
  l.config.roster = 30;
  for (const p of x.roster(l, l.user)) p.contract.salary = l.config.minimum;
  const pieces = x
    .roster(l, l.user, "minors")
    .filter((p) => p.position !== "G")
    .slice(0, 5);
  for (const p of pieces) {
    p.birth = "1998-02-14";
    p.contract = { salary: l.config.minimum, years: 1 };
    for (const k of Object.keys(p.ratings)) p.ratings[k] = 70;
    p.potential = 70;
  }
  d.players[0] = pieces.map((p) => p.id);
  d.picks[1] = [l.picks.find((k) => k.owner === b.id && k.round === 2).id];
  let v = x.judge(l, d);
  assert.deepEqual(v.problems, []);
  assert.equal(v.ok, false);
  const star = x.roster(l, b.id).find((p) => p.position === "C");
  star.birth = "1992-02-14";
  star.contract = { salary: 8000000, years: 2 };
  for (const k of Object.keys(star.ratings)) star.ratings[k] = 90;
  star.potential = 90;
  d.picks[1] = [];
  d.players[1] = [star.id];
  v = x.judge(l, d);
  assert.deepEqual(v.problems, []);
  assert.equal(v.ok, false);
  assert.ok(x.playerValue(l, star, null) > x.playerValue(l, pieces[0], null) * 10);
  const prospect = pieces[0];
  prospect.birth = "2007-02-14";
  prospect.potential = 91;
  assert.ok(x.playerValue(l, prospect, b.id) > x.playerValue(l, pieces[1], b.id) * 5);
});

test("A salary dump needs payment, even behind a lead asset, and retention helps", async () => {
  const { x, l, b, d } = await setup();
  l.config.floor = 0;
  for (const p of x.roster(l, b.id)) p.contract.salary = l.config.minimum;
  const p = l.players.p24;
  p.birth = "1993-01-08";
  p.contract = { salary: 8000000, years: 5 };
  d.picks[0] = [l.picks.find((k) => k.owner === l.user && k.round === 2).id];
  d.picks[1] = [l.picks.find((k) => k.owner === b.id && k.round === 6).id];
  const fair = x.judge(l, d);
  assert.ok(fair.ok, fair.text);
  d.players[0] = [p.id];
  const before = JSON.stringify(l);
  const costly = x.judge(l, d);
  assert.deepEqual(costly.problems, []);
  assert.equal(costly.ok, false);
  assert.match(costly.text, /costly contract/);
  assert.ok(costly.need > fair.need);
  assert.equal(JSON.stringify(l), before);
  assert.deepEqual(x.judge(x.checkLeague(JSON.parse(before)), d), costly);
  const retained = x.judge(l, { ...d, retain: { [p.id]: 0.5 } });
  assert.deepEqual(retained.problems, []);
  assert.ok(retained.need < costly.need);
  p.contract.years = 1;
  const short = x.judge(l, d);
  assert.ok(short.need < costly.need);
  p.contract.next = { salary: 8000000, years: 4 };
  assert.ok(x.judge(l, d).need > short.need);
});

test("Partner wants follow its plan and needs reflect availability, call-ups and cap room", async () => {
  const { x, l, b, d } = await setup();
  b.plan = "Rebuilding";
  const before = JSON.stringify(l);
  const current = x.tradeNeeds(l, d);
  assert.match(current.wants, /picks/);
  assert.match(current.needs, /Depth at G/);
  assert.equal(JSON.stringify(l), before);
  const goalie = x.roster(l, b.id).find((p) => p.position === "G");
  d.players[1] = [goalie.id];
  assert.ok(x.project(l, d).auto.some((a) => a.to === "club"));
  assert.match(x.tradeNeeds(l, d).needs, /Depth at G/);
  for (const p of x.roster(l, b.id, "minors").filter((p) => p.position === "G"))
    p.injury = { until: x.addDays(l.date, 12) };
  assert.match(x.tradeNeeds(l, d).needs, /Help at G/);
  b.plan = "Contending";
  l.config.cap = x.payroll(x.project(l, d).after, b.id).used;
  const tight = x.tradeNeeds(l, d);
  assert.match(tight.needs, /Cap space/);
  assert.match(tight.wants, /Immediate/);
});
