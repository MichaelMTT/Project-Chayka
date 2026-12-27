// J12: a scenario starts the same way every time, and its goal is judged once.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const root = path.join(__dirname, "../..");
const at = (file) =>
  import(pathToFileURL(path.join(root, "src/renderer/sim/franchise", file)).href);
let x;
test.before(async () => {
  x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "core.mts",
        "create.mts",
        "scenarios.mts",
        "season.mts",
        "storage.mts",
        "market.mts",
        "scouting.mts",
      ].map(at),
    )),
  );
  x.quick = (await import(pathToFileURL(path.join(root, "scripts/quick.mjs")).href)).quickEngine;
});
const begin = (id, seed = 5) =>
  x.startScenario(id, { ...x.defaultConfig(), seed }, (c, user) => x.createLeague(c, user));
const judged = (l) => l.news.filter((n) => /goal met|time is up/.test(n.title));

test("the same seed gives the same start, in a career that saves and opens", () => {
  for (const { id } of x.scenarios) {
    const l = begin(id);
    assert.deepEqual(begin(id), l);
    const saved = JSON.parse(JSON.stringify(l));
    assert.deepEqual(x.checkLeague(structuredClone(saved)), saved);
    assert.deepEqual(saved.scenario, l.scenario);
    assert.equal(x.blocker(l), null);
  }
});
test("From the bottom gives the weakest club", () => {
  for (const seed of [1, 2, 3]) {
    const l = begin("bottom", seed);
    assert.equal(x.ranked(l).at(-1), l.user);
    assert.equal(l.scenario.until, l.season + 2);
  }
});
test("One last run gives an old, strong club without its first-round picks", () => {
  const l = begin("last-run"),
    top = x.ranked(l).slice(0, 8);
  const age = (id) => {
    const own = x.roster(l, id);
    return own.reduce((n, p) => n + x.ageOf(l, p), 0) / own.length;
  };
  assert.ok(top.includes(l.user));
  assert.equal(Math.max(...top.map(age)), age(l.user));
  assert.equal(l.picks.filter((p) => p.round === 1 && p.owner === l.user).length, 0);
  const plain = x.createLeague(l.config, l.user);
  assert.equal(l.picks.length, plain.picks.length, "the picks moved, none was lost");
  assert.ok(l.picks.every((p) => l.clubs.some((c) => c.id === p.owner)));
});
test("Eight clubs is a small league with its own playoffs", () => {
  const l = begin("eight");
  assert.deepEqual([l.clubs.length, l.config.playoffClubs, l.config.games], [8, 4, 82]);
  assert.equal(x.ranked(l).indexOf(l.user), 5);
});
test("an era has the clubs, games, playoffs and ties of its season", () => {
  for (const [id, year, clubs, games, places, overtime, fromBottom] of [
    ["1972", 1972, 16, 78, 8, "tie", 3],
    ["1992", 1992, 24, 84, 16, "5v5-tie", 1],
  ]) {
    const l = begin(id),
      c = l.config;
    assert.deepEqual(
      [l.season, l.clubs.length, c.games, c.playoffClubs, c.bestOf, c.overtime],
      [year, clubs, games, places, 7, overtime],
    );
    assert.equal(x.ranked(l).indexOf(l.user), clubs - fromBottom);
    assert.equal(l.source.kind, "original");
    for (const { id: club } of l.clubs)
      assert.equal(l.schedule.filter((g) => [g.home, g.away].includes(club)).length, games);
    assert.equal(l.date.slice(0, 4), String(year));
  }
});
test("Impatient owner starts with little trust and is judged by it", () => {
  const l = begin("owner");
  assert.equal(x.ranked(l).indexOf(l.user), 24);
  assert.equal(l.office.trust, x.ownerTrust.start);
  l.office.trust = x.ownerTrust.goal - 1;
  x.judgeScenario(l, l.user);
  assert.equal(l.scenario.result, undefined, "the title alone is not the goal");
  l.office.trust++;
  x.judgeScenario(l, l.clubs.find((c) => c.id !== l.user).id);
  assert.equal(l.scenario.result.met, true);
});
test("a goal is met or missed, and judged once", () => {
  const l = begin("bottom");
  x.judgeScenario(l, l.clubs[0].id);
  assert.equal(l.scenario.result, undefined, "a season is left");
  assert.match(x.scenarioText(l), /3 seasons left/);
  const met = structuredClone(l);
  met.season++;
  met.series = [
    { round: 1, winner: met.user, clubs: [met.user, met.clubs.find((c) => c.id !== met.user).id] },
  ];
  x.judgeScenario(met, met.clubs[0].id);
  assert.equal(met.scenario.result, undefined, "one round is not enough");
  met.series.push({ ...met.series[0], round: 3, winner: null });
  x.judgeScenario(met, met.clubs[0].id);
  assert.deepEqual(met.scenario.result, { season: met.season, met: true });
  const missed = structuredClone(l);
  missed.season = missed.scenario.until;
  assert.match(x.scenarioText(missed), /last season/);
  x.judgeScenario(missed, missed.clubs[0].id);
  assert.deepEqual(missed.scenario.result, { season: missed.season, met: false });
  for (const c of [met, missed]) {
    c.season++;
    x.judgeScenario(c, c.user);
    assert.equal(judged(c).length, 1);
  }
});
test("a title goal needs the title", () => {
  const l = begin("last-run");
  l.series = [{ clubs: [l.user, "x"] }];
  x.judgeScenario(l, l.clubs.find((c) => c.id !== l.user).id);
  assert.equal(l.scenario.result, undefined);
  x.judgeScenario(l, l.user);
  assert.equal(l.scenario.result.met, true);
});
test("a season played to the end judges the goal and the career goes on", async () => {
  let l = begin("eight", 2);
  l.scenario.until = l.season;
  l.affiliate.schedule = [];
  for (let i = 0; i < 100 && !(l.season > l.scenario.until); i++) {
    l = (await x.advance(l, x.quick, l.phase === "Free agency" ? "week" : "month")).league;
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    else if (x.blocker(l)) {
      l = x.assistantRoster(l);
      x.fitCap(l, l.user, (p) => x.waive(l, p));
    }
  }
  assert.equal(l.season, l.scenario.until + 1);
  assert.equal(l.scenario.result.met, l.history[0].champion === l.user);
  assert.equal(judged(l).length, 1);
});
test("a career without a scenario, or with one this version does not know, has no goal", () => {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  assert.equal("scenario" in l, false);
  for (const s of [undefined, null, "x", { id: "later", until: 2030 }, { id: "bottom" }]) {
    l.scenario = s;
    assert.equal(x.scenarioText(l), "");
    x.judgeScenario(l, l.user);
    assert.equal(judged(l).length, 0);
  }
});
