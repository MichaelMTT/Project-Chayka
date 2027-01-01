const test = require("node:test"),
  assert = require("node:assert/strict");
const base = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "clauses",
        "core",
        "create",
        "market",
        "preseason",
        "campCompetition",
        "campReadiness",
        "season",
        "storage",
        "records",
        "managedAdvance",
        "lines",
        "assistant",
        "upgrade",
      ].map((n) => import(base + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
const fresh = (x, year = 2026) =>
  x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    nhlRules: true,
    startYear: year,
    seed: 274,
  });
const copy = (l) => JSON.parse(JSON.stringify(l));
test("later camp exhibitions are optional, must fit, and use normal calendar and save checks", async () => {
  const x = await load(),
    l = fresh(x, 2027);
  l.config.startYear = 2026;
  l.phase = "Training camp";
  l.date = "2027-09-20";
  const before = copy(l);
  assert.equal(x.canScheduleCamp(l), true);
  const scheduled = x.scheduleCamp(l);
  assert.deepEqual(copy(l), before);
  assert.deepEqual(l.schedule, scheduled.schedule);
  assert.equal(l.rng, scheduled.rng);
  assert.throws(() => x.scheduleCamp(scheduled), /fit/);
  for (const m of [
    { date: "2027-09-23" },
    { phase: "Regular season" },
    { level: "AHL" },
    { schedule: [] },
  ]) {
    assert.equal(x.canScheduleCamp({ ...l, ...m }), false);
  }
  const saved = x.checkLeague(copy(scheduled));
  const next = x.checkLeague(copy((await x.managedAdvance(saved, x.quickEngine, "phase")).league));
  assert.equal(next.date, "2027-10-07");
  assert.equal(next.preseason.games.filter((g) => g.result).length, 16);
  assert.deepEqual(next.stats, {});
  const bad = copy(next);
  bad.preseason.games[0].date = "2027-10-04";
  assert.throws(() => x.checkLeague(bad), /preseason/);
});
test("a club change never credits another team or legacy aggregate to a camp assessment", async () => {
  const x = await load(),
    l = x.startPreseason(fresh(x));
  const game = l.preseason.games.find((g) => [g.home, g.away].includes(l.user));
  l.date = game.date;
  const setup = x.setupFor(l, game),
    r = await x.quickEngine.result(setup);
  x.recordGame(l, game, r, setup);
  const id = setup.teams.find((t) => t.clubId === l.user).lines.forwards[0][0];
  const line = l.preseason.stats[id],
    initial = x.campReadiness(l, id);
  assert.equal(initial.evidence.camp.games, 1);
  const other = l.clubs.find((c) => c.id !== l.user).id;
  line.stints.push([other, l.date, l.date, 2, 500, 20, 5, 0, 0]);
  line.gp += 2;
  line.g += 20;
  line.clubId = other;
  assert.deepEqual(x.campReadiness(l, id), initial);
  delete line.stints;
  assert.equal(x.campReadiness(l, id).evidence.camp, null);
});
test("camp comparisons respect protection, injury and exclusions without changing the assistant plan", async () => {
  const x = await load(),
    l = x.startPreseason(fresh(x));
  const old = x.rosterPlan(l).steps;
  const entry = x.campCompetition(l).find((r) => r.candidate.p.status === "club");
  assert.ok(entry);
  const p = entry.candidate.p;
  assert.equal(
    x.campCompetition(l, [p.id]).some((r) => r.candidate.p.id === p.id),
    false,
  );
  assert.deepEqual(x.rosterPlan(l).steps, old);
  l.assistant = { keep: [p.id], called: [] };
  assert.match(x.campCompetition(l).find((r) => r.candidate.p.id === p.id).advice, /Keep on/);
  p.injury = { until: "2026-10-15" };
  assert.ok(!x.campCompetition(l).some((r) => r.candidate.p.id === p.id));
  assert.deepEqual(x.campCompetition({ ...l, phase: "Regular season" }), []);
});
test("the floor review uses actual recall costs and open places without offering a contract", async () => {
  const x = await load(),
    l = x.startPreseason(fresh(x));
  const before = x.payroll(l, l.user);
  assert.equal(x.floorReview(l), null);
  l.config.floor = before.used + 2000000;
  const none = x.floorReview(l);
  assert.equal(none.insufficient, true);
  assert.equal(none.options.length, 0);
  const p = x.roster(l, l.user).find((p) => !x.needsWaivers(l, p) && !x.cannotMoveDown(l, p));
  const after = x.sendDown(l, p.id),
    gap = x.floorReview(after);
  assert.equal(gap.places, 1);
  assert.equal(gap.options.length, 1);
  const one = x.callUp(after, gap.options[0].player.id);
  assert.equal(x.payroll(one, l.user).used - x.payroll(after, l.user).used, gap.options[0].charge);
  assert.ok(gap.insufficient);
});
test("unsigned college and junior routes offer eligibility checks only to the rights holder", async () => {
  const x = await load(),
    l = fresh(x);
  const p = Object.values(l.players).find((p) => p.status === "pool");
  p.clubId = l.user;
  p.status = "rights";
  for (const league of ["NCAA", "WHL", "Liiga"]) {
    p.worldOrigin = { league, team: "Test", id: "a", date: l.date };
    const read = x.campReadiness(l, p.id);
    assert.equal(read.window, "Uncertain");
    assert.match(
      read.nextStep,
      league === "NCAA" ? /college/ : league === "WHL" ? /junior/ : /agreement/,
    );
    assert.equal(
      x.campReadiness({ ...l, user: l.clubs.find((c) => c.id !== l.user).id }, p.id).nextStep,
      null,
    );
  }
});
