const test = require("node:test");
const assert = require("node:assert/strict");
let x;
test.before(async () => {
  x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "market", "clubs", "create"].map(
        (name) => import("../../src/renderer/sim/franchise/" + name + ".mts"),
      ),
    )),
  );
});
const make = () =>
  x.createLeague({ ...x.defaultConfig(), seed: 26, clubs: 16, playoffClubs: 8, games: 42 });

test("the next draft in free agency uses the new season, including lottery restrictions", () => {
  const l = make();
  l.phase = "Free agency";
  // As in openMarket, undrafted players leave the pool. The new board is not available yet.
  for (const p of Object.values(l.players)) if (p.status === "pool") p.status = "free";
  l.date = x.seasonDates(l.season).market;
  for (const g of l.schedule) g.result = { score: [3, 1], finish: "REG" };
  l.series = [{ clubs: l.clubs.slice(0, 8).map((c) => c.id) }];
  l.lotteryWins = [l.season - 1, l.season].map((year) => ({ id: l.user, year }));
  l.picks = l.picks.filter((k) => k.year > l.season + 1);
  const camp = { ...l, season: l.season + 1, phase: "Training camp", schedule: [], series: [] };
  const quote = x.pickPrices(l),
    opening = x.pickPrices(camp);
  const before = l.rng;
  for (const k of l.picks) assert.equal(quote(k, null), opening(k, null), k.id);
  const [a, b] = l.clubs;
  const first = (club) =>
    l.picks.find((k) => k.original === club.id && k.year === l.season + 2 && k.round === 1);
  const d = { clubs: [a.id, b.id], players: [[], []], picks: [[first(a).id], [first(b).id]] };
  const one = x.judge(l, d),
    two = x.judge(camp, d);
  assert.equal(one.need, two.need);
  assert.equal(one.get, two.get);
  assert.equal(l.rng, before);
});

for (const costly of [true, false])
  test(
    "salary floor: " +
      (costly ? "decline a legal but underwater dump" : "allow a compensated short-term upgrade"),
    () => {
      const l = make();
      const [from, to] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
      for (const p of Object.values(l.players)) {
        if (p.status === "free") delete l.players[p.id];
        else if (p.contract) p.contract = { salary: 1_000_000, years: 2 };
      }
      const defender = (club, level, salary, years) => {
        const p = x
          .roster(l, club)
          .filter((p) => x.group(p.position) === "D")
          .sort((a, b) => x.quality(a) - x.quality(b))[0];
        p.birth = "1996-01-01";
        for (const key in p.ratings) p.ratings[key] = level;
        p.contract = { salary, years };
        return p;
      };
      const p = defender(from, costly ? 70 : 78, costly ? 11_000_000 : 4_000_000, costly ? 6 : 1);
      const q = defender(to, 64, 1_000_000, 2);
      for (const { id } of l.clubs) {
        const target = id === from ? 98_000_000 : id === to ? 65_000_000 : 80_000_000;
        l.dead.push({ clubId: id, amount: target - x.payroll(l, id).used, years: 1 });
      }
      const extra = l.picks.find((k) => k.owner === from && k.round === 3);
      const d = { clubs: [from, to], players: [[p.id], [q.id]], picks: [[extra.id], []] };
      const v = x.judge(l, d);
      assert.deepEqual(v.problems, []);
      assert.equal(v.ok, !costly, JSON.stringify([v.need, v.get, x.worth(x.quality(p), l.config)]));
      const before = x.payroll(l, to);
      x.reachFloor(l);
      assert.equal(p.clubId, costly ? from : to);
      assert.equal(q.clubId, costly ? to : from);
      assert.equal(extra.owner, costly ? from : to);
      assert.equal(l.moves.filter((m) => m.kind === "Trade").length, +!costly);
      assert.equal(
        x.payroll(l, to).floorShortfall,
        before.floorShortfall - (costly ? 0 : 3_000_000),
      );
    },
  );
