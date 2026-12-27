// M16: today's rules stay as they are, and a league can have ties or another overtime.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "../..");
const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const sim = "src/renderer/sim/";
let x, live, lab;
test.before(async () => {
  x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "eras", "lines", "market", "records", "season", "storage"].map((f) =>
        load(`${sim}franchise/${f}.mts`),
      ),
    )),
  );
  x.quick = (await load("scripts/quick.mjs")).quickEngine;
  live = (await load(sim + "engine/liveEngine.mts")).liveEngine;
  lab = await load("scripts/simlab.mjs");
});
const league = (more) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 5, ...more });
const play = (seed, overtime, playoff = false) => {
  const setup = lab.labGame("league", seed);
  setup.rules = { playoff, ...(overtime && { overtime }) };
  return live.result(setup);
};
// Games of labGame that are level after 60 minutes under today's rule
let level;
const levelSeeds = async () => {
  if (level) return level;
  level = [];
  for (let seed = 1; level.length < 8; seed++)
    if ((await play(seed)).finish !== "REG") level.push(seed);
  return level;
};

test("today's rule adds nothing to a game or a table", () => {
  const l = league();
  assert.deepEqual(x.setupFor(l, l.schedule[0]).rules, { playoff: false, injuries: true });
  assert.deepEqual(x.setupFor(league({ overtime: "3v3" }), l.schedule[0]).rules, {
    playoff: false,
    injuries: true,
  });
  assert.equal("t" in x.standings(l)[0], false);
  assert.equal(x.recordText({ w: 3, l: 2, otl: 1 }), "3-2-1");
});
test("without overtime a level game is a tie after 60 minutes", async () => {
  for (const seed of await levelSeeds()) {
    const r = await play(seed, { skaters: 0, shootout: false });
    assert.equal(r.finish, "TIE");
    assert.equal(r.score[0], r.score[1]);
    assert.equal(r.final.period, 3);
    assert.equal(r.events.filter((e) => e.type === "final").length, 1);
  }
});
test("overtime has the skaters of the rule and ends with a goal, a tie or a shootout", async () => {
  const seen = new Set();
  const full = new Set();
  for (const skaters of [4, 5])
    for (const shootout of [false, true])
      for (const seed of await levelSeeds()) {
        const r = await play(seed, { skaters, shootout });
        seen.add(skaters + r.finish);
        assert.ok((shootout ? ["OT", "SO"] : ["OT", "TIE"]).includes(r.finish));
        assert.equal(r.score[0] === r.score[1], r.finish === "TIE");
        const strengths = r.events
          .filter((e) => e.period === 4 && e.strength)
          .map((e) => e.strength);
        // A penalty of the third period can run on, so not every overtime starts at full strength.
        if (strengths.includes(`${skaters}v${skaters}`)) full.add(skaters + " " + seed);
        for (const s of strengths)
          assert.ok(
            s.split("v").every((n) => +n >= 3 && +n <= (skaters === 4 ? 5 : 6)),
            s,
          );
      }
  for (const n of [4, 5])
    assert.ok([...full].filter((k) => k.startsWith(n + " ")).length >= 6, n + " a side");
  for (const s of ["4OT", "4TIE", "4SO", "5TIE"]) assert.ok(seen.has(s), s + " never happened");
});
test("the playoffs never end level, whatever the rule", async () => {
  for (const seed of await levelSeeds()) {
    const r = await play(seed, { skaters: 0, shootout: false }, true);
    assert.equal(r.finish, "OT");
    assert.notEqual(r.score[0], r.score[1]);
  }
});
test("a tied game replays the same, and an unknown rule is refused", async () => {
  const seed = (await levelSeeds())[0],
    rule = { skaters: 5, shootout: false };
  assert.deepEqual(await play(seed, rule), await play(seed, rule));
  await assert.rejects(play(seed, { skaters: 2, shootout: false }), /overtime/);
  await assert.rejects(play(seed, { skaters: 0, shootout: true }), /overtime/);
  assert.match(x.checkConfig({ ...x.defaultConfig(), overtime: "6v6" }).join(), /60 minutes/);
});
test("a penalty in overtime with four a side", async () => {
  const { fourAside } = await load("src/renderer/engine/rules.mts");
  const both = (a, b) => [fourAside(a, b), fourAside(b, a)];
  assert.deepEqual(both(0, 0), [4, 4]);
  assert.deepEqual(both(0, 1), [4, 3]);
  assert.deepEqual(both(0, 2), [5, 3]);
  assert.deepEqual(both(1, 1), [3, 3]);
  assert.deepEqual(both(1, 2), [4, 3]);
});
test("points and records follow the rule of the league", () => {
  const table = (overtime) => {
    const l = league({ overtime }),
      [a, b] = l.clubs.map((c) => c.id);
    const g = l.schedule.slice(0, 4);
    g.forEach((q) => Object.assign(q, { home: a, away: b }));
    const put = (q, score, finish) => (q.result = { score, finish });
    put(g[0], [3, 1], "REG");
    put(g[1], [2, 3], "OT");
    put(g[2], x.hasTies(l.config) ? [2, 2] : [2, 3], x.hasTies(l.config) ? "TIE" : "SO");
    put(g[3], [1, 4], "REG");
    const row = x.standings(l).find((r) => r.clubId === a);
    // The same order as in the table: the club behind drafts and claims first.
    assert.deepEqual(new Set(x.standing(l).slice(-2)), new Set([a, b]));
    return [x.recordText(row), row.pts, row.home.join("-"), row.form.join(" ")];
  };
  assert.deepEqual(table(undefined), ["1-1-2", 4, "1-1-2", "W OT OT L"]);
  assert.deepEqual(table("tie"), ["1-2-1", 3, "1-2-1", "W L T L"]);
  assert.deepEqual(table("5v5-tie"), ["1-2-1", 3, "1-2-1", "W L T L"]);
  assert.deepEqual(table("4v4-tie"), ["1-1-1-1", 4, "1-1-2", "W OT T L"]);
});
test("a season with ties adds up, saves and opens", async () => {
  let l = league({ overtime: "tie", startYear: 1972, games: 40 });
  for (let i = 0; i < 30 && !l.history.length; i++) {
    if (x.blocker(l)) l = x.assistantRoster(l);
    l = (await x.advance(l, x.quick, "month")).league;
  }
  const [year] = l.history,
    { standings } = year;
  const sum = (k) => standings.reduce((n, r) => n + r[k], 0);
  assert.ok(sum("t") > 0 && sum("t") % 2 === 0);
  assert.equal(sum("otl"), 0);
  assert.equal(sum("w"), sum("l"));
  assert.equal(sum("pts"), sum("gp"), "two points in every game");
  for (const r of standings) assert.equal(r.gp, r.w + r.l + r.t);
  // One goalie of record for each club and game, and no playoff game is a tie
  const goalies = Object.entries(l.stats).filter(([id]) => l.players[id]?.position === "G");
  assert.equal(
    goalies.reduce((n, [, s]) => n + s.w + s.l + s.t + s.otl, 0),
    sum("gp"),
  );
  assert.ok(Object.values(l.playoffStats).every((s) => !s.t));
  const saved = JSON.parse(JSON.stringify(l));
  assert.deepEqual(x.checkLeague(structuredClone(saved)), saved);
});
