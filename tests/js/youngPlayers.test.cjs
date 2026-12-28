// Clubs run by the computer give young players and later draft picks a fair chance.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["clubs", "core", "create", "growth", "market", "scale", "season"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x, seed = 4) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
const aged = (l, p, age) => (p.birth = `${+l.date.slice(0, 4) - age}-01-01`);
const rate = (p, rating) => {
  for (const k of Object.keys(p.ratings)) p.ratings[k] = rating;
};
/** The only free agent, so a test knows who can be signed */
function onlyFree(x, l, age, rating, potential) {
  const [p, ...rest] = Object.values(l.players).filter(
    (q) => q.status === "free" && q.position === "C",
  );
  for (const q of Object.values(l.players))
    if (q.status === "free" && q !== p) delete l.players[q.id];
  assert.ok(rest.length || p);
  aged(l, p, age);
  rate(p, rating);
  p.potential = potential;
  return p;
}

test("a club signs a young free agent for what the player can become", async () => {
  const x = await load();
  const after = (age, potential, more = () => {}) => {
    const l = league(x),
      p = onlyFree(x, l, age, 62, potential);
    more(l, p);
    x.giveChances(l);
    return { l, p };
  };
  const { l, p } = after(22, 84);
  assert.equal(p.status, "minors", "with the affiliate, not in a veteran's place");
  assert.notEqual(p.clubId, l.user, "never for the user");
  assert.equal(p.contract.years, 2);
  assert.ok(x.payroll(l, p.clubId).space >= 0);
  assert.equal(after(x.late.until, 84).p.status, "minors");
  assert.equal(after(x.late.until + 1, 84).p.status, "free", "too old to wait for");
  assert.equal(after(22, 66).p.status, "free", "no regular in sight");
  const full = after(22, 84, (l) => {
    for (const c of l.clubs) {
      const one = x.roster(l, c.id)[0];
      for (let i = 0; i < x.late.full; i++) {
        const id = `t-${c.id}-${i}`;
        l.players[id] = { ...structuredClone(one), id, status: "minors" };
      }
    }
  });
  assert.equal(full.p.status, "free", "every club has all the contracts it wants");
});

test("a club keeps a prospect of 25 in its affiliate, and lets one of 26 go", async () => {
  const x = await load();
  const kept = (age) => {
    const l = league(x),
      club = l.clubs.find((c) => c.id !== l.user);
    const p = x.roster(l, club.id, "minors").find((q) => q.position !== "G");
    aged(l, p, age);
    rate(p, 68);
    Object.assign(p, { potential: 84, contract: { salary: l.config.minimum, years: 1 } });
    x.keepOwn(l);
    return !!p.contract.next;
  };
  assert.equal(kept(25), true);
  assert.equal(kept(26), false);
});

test("a close call at camp goes to the young player, a clear one to the better player", async () => {
  const x = await load(),
    l = league(x);
  const [old, young] = x.roster(l, l.clubs[1].id).filter((p) => p.position === "C");
  aged(l, old, 31);
  aged(l, young, 21);
  const ahead = (veteran, prospect, potential = 88) => {
    rate(old, veteran);
    rate(young, prospect);
    young.potential = potential;
    return x.campRank(l, young) > x.campRank(l, old);
  };
  assert.equal(ahead(76, 76), true);
  assert.equal(ahead(80, 75), false);
  assert.equal(ahead(76, 76, 76), false, "someone who is done growing gets no help");
  aged(l, young, 30);
  assert.equal(ahead(76, 76), false);
});

test("about one in eleven young players with a low ceiling blooms late each year, others do not", async () => {
  const x = await load(),
    l = league(x);
  l.players = {};
  for (let i = 0; i < 40; i++) x.makeClass(l, 2026);
  const other = l.clubs.find((c) => c.id !== l.user);
  l.season = 2028;
  l.date = "2028-09-20";
  const all = Object.values(l.players),
    before = new Map(all.map((p) => [p.id, x.promise(p)]));
  for (const p of all) Object.assign(p, { status: "minors", clubId: other.id });
  x.reconsider(l);
  // A breakout adds four at most. Since J25 a very good year can add three more, but seldom does.
  const rose = (low, high) => {
    const some = all.filter((p) => before.get(p.id) >= low && before.get(p.id) < high);
    return some.filter((p) => x.promise(p) - before.get(p.id) >= 7).length / some.length;
  };
  assert.ok(rose(60, 68) > 0.06 && rose(60, 68) < 0.11, `${rose(60, 68)} below 68`);
  assert.ok(rose(73, 84) < 0.03, `${rose(73, 84)} above 73`);
});

test("the summer calendar gives those chances before the market opens", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs"),
    l = league(x);
  const { market } = x.seasonDates(l.season);
  l.phase = "Draft";
  l.date = x.addDays(market, -4);
  l.schedule = [];
  const p = onlyFree(x, l, 22, 62, 84);
  let n = l;
  for (let i = 0; i < 3; i++) n = (await x.advance(n, quickEngine, "day")).league;
  assert.ok(n.date < market, n.date);
  assert.equal(n.players[p.id].status, "minors");
});
