// J16: morale spreads out, each player weighs things differently, and events count within two weeks.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "morale", "season", "scouting"].map((n) => import(f + n + ".mts")),
    )),
  );
const quick = async () => (await import("../../scripts/quick.mjs")).quickEngine;

test("a benched regular complains within 14 days, with the reason, on whatever day it begins", async () => {
  const x = await load();
  for (let shift = 0; shift < 7; shift++) {
    const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 7 });
    l.phase = "Regular season";
    // A game every other day, in place of the few that a small league plays.
    l.schedule = [];
    const p = x
        .roster(l, l.user)
        .filter((q) => q.position === "C")
        .sort((a, b) => x.overall(b) - x.overall(a))[0],
      benched = x.addDays("2026-12-01", shift),
      other = l.clubs.find((c) => c.id !== l.user).id;
    l.stats[p.id] = { gp: 0, toi: 0, g: 0, a: 0, clubId: l.user };
    let told = null;
    for (let d = 0; d < 80 && !told; d++) {
      l.date = x.addDays("2026-10-20", d);
      if (new Date(l.date).getUTCDay() === 1) x.settleMorale(l);
      told = l.news.find((n) => n.title === `${p.name} is unhappy`)?.date;
      if (d % 2) continue;
      l.schedule.push({
        id: "g" + d,
        date: l.date,
        home: d % 4 ? l.user : other,
        away: d % 4 ? other : l.user,
        result: { score: d % 3 ? [2, 1] : [1, 2], finish: "REG", shots: [1, 1], goals: [] },
      });
      if (l.date >= benched) continue;
      l.stats[p.id].gp++;
      l.stats[p.id].toi += 1200;
    }
    assert.ok(told && told >= benched, `not told, or too early: ${told}`);
    const days = x.daysBetween(benched, told);
    assert.ok(days <= 14, `${days} days`);
    assert.match(l.news.find((n) => n.date === told).body, /^Hardly plays\. Put the player/);
  }
});
test("players weigh the same thing differently, and all natures occur", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 3 }),
    count = {};
  for (const p of Object.values(l.players)) count[x.natureOf(p)] = (count[x.natureOf(p)] ?? 0) + 1;
  assert.deepEqual(Object.keys(count).sort(), Object.keys(x.natures).sort());
  const list = Object.values(l.players).filter((p) => p.status === "club" && p.position === "C");
  const down = (nature) => {
    const p = list.find(
      (q) =>
        x.natureOf(q) === nature &&
        list.filter((o) => o.clubId === q.clubId && x.overall(o) > x.overall(q)).length < 3,
    );
    p.status = "minors";
    return x.moraleReasons(l, p).find((r) => /^Belongs in the NHL/.test(r.label)).by;
  };
  assert.ok(down("Ambitious") < down("Balanced"));
  assert.ok(down("Easy-going") > down("Balanced"));
});
test("a losing streak is felt, and one win ends it", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 3 }),
    p = x.roster(l, l.user)[0],
    mine = l.schedule.filter((g) => [g.home, g.away].includes(l.user)).slice(0, 7);
  const set = (g, won) =>
    (g.result = { score: (g.home === l.user) === won ? [3, 1] : [1, 3], finish: "REG", goals: [] });
  mine.slice(0, 6).forEach((g) => set(g, false));
  const label = () => x.moraleReasons(l, p).find((r) => /in a row$/.test(r.label));
  assert.equal(label().label, "6 losses in a row");
  assert.ok(label().by < 0 && label().help);
  set(mine[6], true);
  assert.equal(label(), undefined);
});
test("late in a season the middle half of the players lies about 45 to 75", async () => {
  const x = await load(),
    engine = await quick();
  let l = x.createLeague({ ...x.defaultConfig(), seed: 6 });
  l.affiliate.schedule = [];
  while (l.date < "2027-03-01") {
    l = (await x.advance(l, engine, "month")).league;
    if (x.blocker(l)) {
      l = x.assistantRoster(l);
      x.fitCap(l, l.user, (p) => x.waive(l, p));
    }
  }
  const all = Object.values(l.players)
      .filter((p) => p.status === "club")
      .map(x.moraleOf)
      .sort((a, b) => a - b),
    low = all[Math.floor(all.length / 4)],
    high = all[Math.floor((all.length * 3) / 4)];
  assert.ok(low >= 42 && low <= 52, `from ${low}`);
  assert.ok(high >= 70 && high <= 79, `to ${high}`);
});
