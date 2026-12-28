// J25: where a young player ends depends on the years between, not on a number from the start.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "season", "scale", "staff"].map((n) => import(f + n + ".mts")),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;

/** Many players of 20 at the user's club, whose staff are all average unless given */
function group(x, { staff = {}, goalies = false, status = "club", count = 600 } = {}) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  for (const s of l.staff) if (s.clubId === l.user) s.rating = staff[s.role] ?? x.AVERAGE;
  const list = Object.values(l.players)
    .filter((p) => (p.position === "G") === goalies)
    .slice(0, count);
  l.players = Object.fromEntries(list.map((p) => [p.id, p]));
  l.stats = {};
  for (const p of list) {
    for (const k of Object.keys(p.ratings))
      if ((k === "goaltending") === goalies) p.ratings[k] = 70;
    Object.assign(p, { clubId: l.user, status, potential: 82, morale: 60 });
    p.birth = `${l.season - 20}-07-01`;
  }
  l.date = `${l.season + 1}-09-10`;
  return { l, list };
}
const line = (l, p, gp, minutes) =>
  (l.stats[p.id] = { playerId: p.id, gp, toi: gp * minutes * 60, g: 0, a: 0 });
const texts = (x, l, p) =>
  x
    .outlooks(l)(p)
    .map((r) => r.text);
const sum = (x, l, p) =>
  x
    .outlooks(l)(p)
    .reduce((n, r) => n + r.by, 0);

test("a tendency to learn shows over the years, and no single year is certain", async () => {
  const x = await load(),
    { list } = group(x);
  const quick = list.filter((p) => x.learning(p) > 0.4);
  const seasons = Array.from({ length: 6 }, (_, i) => 2026 + i);
  assert.ok(mean(quick.flatMap((p) => seasons.map((s) => x.learnsIn(p, s)))) > 0.2);
  assert.ok(
    quick.some((p) => seasons.some((s) => x.learnsIn(p, s) < -0.2)),
    "a quick learner can have a slow year",
  );
  assert.ok(Math.abs(mean(list.flatMap((p) => seasons.map((s) => x.learnsIn(p, s))))) < 0.05);
  for (const p of list)
    for (const s of seasons) {
      const by = x.learnsIn(p, s);
      assert.ok(by >= -1 && by <= 1);
      assert.equal(by, x.learnsIn(p, s), "the same season gives the same answer");
    }
});
test("more minutes in the league raise a ceiling, few lower it", async () => {
  const x = await load(),
    { l, list } = group(x);
  const [a] = list;
  list.slice(1, 60).forEach((p) => line(l, p, 80, 15));
  const at = (minutes) => {
    line(l, a, 80, minutes);
    return sum(x, l, a);
  };
  const [few, usual, many] = [8, x.group(a.position) === "D" ? 19.5 : 15, 25].map(at);
  assert.ok(few < usual && usual < many, `${few}, ${usual}, ${many}`);
  assert.ok(many - few <= 0.7 + 1e-9, "ice time alone settles nothing");
  assert.ok(texts(x, l, a).includes("had a big role"));
});
test("games missed through injury are not held against a young player", async () => {
  const x = await load(),
    { l, list } = group(x);
  const [hurt, sat] = list;
  list.slice(2, 60).forEach((p) => line(l, p, 80, 15));
  line(l, hurt, 20, 15);
  line(l, sat, 20, 15);
  hurt.away = 142;
  assert.ok(texts(x, l, sat).includes("hardly played"));
  assert.ok(!texts(x, l, hurt).includes("hardly played"));
  assert.ok(texts(x, l, hurt).includes("lost time to injury"));
  // The whole season gone: no games to judge, only the time lost.
  delete l.stats[hurt.id];
  hurt.away = 190;
  assert.ok(!texts(x, l, hurt).includes("hardly played"));
});
test("a long injury costs growth, but less than a season in the stands", async () => {
  const x = await load();
  const grown = (gp, away) => {
    const { l, list } = group(x);
    const [first, ...rest] = list;
    line(l, first, 80, 15);
    for (const p of rest) {
      if (gp) line(l, p, gp, 15);
      if (away) p.away = away;
    }
    const before = mean(rest.map(x.overall));
    x.develop(l, 12);
    return mean(rest.map(x.overall)) - before;
  };
  const [full, hurt, stands] = [grown(80, 0), grown(30, 119), grown(8, 0)];
  assert.ok(full > hurt && hurt > stands, `${full}, ${hurt}, ${stands}`);
});
test("a day out in the season is counted, and the count ends at camp", async () => {
  const x = await load();
  const engine = (await import("../../scripts/quick.mjs")).quickEngine;
  let l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 3,
    injuries: false,
  });
  const p = Object.values(l.players).find((q) => q.clubId && q.clubId !== l.user);
  const past = (from) => x.daysBetween(from, l.date);
  while (l.phase !== "Regular season") l = (await x.advance(l, engine, "day")).league;
  const from = l.date,
    day = x.addDays(from, 5);
  l.players[p.id].injury = { description: "Knee injury", until: day };
  while (past(from) < 12) l = (await x.advance(l, engine, "day")).league;
  assert.equal(l.players[p.id].injury, null);
  assert.equal(l.players[p.id].away, 5);
});
test("good staff change the odds for skaters and goalies without settling them", async () => {
  const x = await load();
  const after = (rating, goalies) => {
    const role = goalies
      ? { "Goalie coach": rating }
      : { "Head coach": rating, "Assistant coach": rating };
    const { l, list } = group(x, { staff: role, goalies, status: "minors" });
    for (let y = 0; y < 4; y++, l.season++) {
      l.date = `${l.season}-09-10`;
      x.reconsider(l);
    }
    return list.map(x.promise);
  };
  for (const goalies of [false, true]) {
    const weak = after(50, goalies),
      good = after(85, goalies);
    assert.ok(mean(good) - mean(weak) > (goalies ? 0.8 : 1.5), `${mean(good)}, ${mean(weak)}`);
    assert.ok(Math.min(...good) < mean(weak), "some still fail");
    assert.ok(Math.max(...weak) > mean(good), "some still break through");
  }
});
test("average staff neither raise nor lower a ceiling", async () => {
  const x = await load(),
    { l } = group(x);
  assert.equal(x.ceilingFrom(l, l.user, false), 0);
  assert.equal(x.ceilingFrom(l, l.user, true), 0);
});
