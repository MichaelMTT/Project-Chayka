const test = require("node:test");
const assert = require("node:assert/strict");
const base = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "campReadiness",
        "core",
        "create",
        "lines",
        "preseason",
        "records",
        "season",
        "storage",
        "upgrade",
      ].map((name) => import(base + name + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );

const fresh = (x) =>
  x.createLeague({ ...x.defaultConfig(), seed: 274, clubs: 8, games: 28, playoffClubs: 4 });

function stint(x, l, weeks, { games, minutes, shots = 0, club = l.user, date = l.date } = {}) {
  const first = x.addDays(date, -7 * weeks);
  return {
    ...x.blank(l.season, false, club),
    gp: games,
    toi: games * minutes * 60,
    sa: shots,
    stints: [[club, first, date, games, games * minutes * 60, 0, 0, shots, 0]],
  };
}

function hideAbility(p) {
  for (const field of ["ratings", "potential", "ceiling", "growth"]) {
    Object.defineProperty(p, field, {
      get() {
        throw new Error("Read unobserved " + field);
      },
    });
  }
}

test("old saves and real recorded exhibitions alone offer no readiness window", async () => {
  const x = await load();
  const legacy = x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(fresh(x)))));
  const first = x.roster(legacy, legacy.user).find((p) => p.position !== "G");
  const noEvidence = x.campReadiness(legacy, first.id);
  assert.equal(noEvidence.window, "Uncertain");
  assert.equal(noEvidence.nextStep, null);
  assert.equal(x.campReadiness(legacy, "missing"), null);

  const l = x.startPreseason(fresh(x));
  const game = l.preseason.games.find((g) => g.home === l.user || g.away === l.user);
  l.date = game.date;
  const setup = x.setupFor(l, game);
  const report = await x.quickEngine.result(setup);
  x.recordGame(l, game, report, setup);
  const id = setup.teams[game.home === l.user ? 0 : 1].lines.forwards[0][0];
  const raw = x.campReadiness(l, id);
  assert.equal(raw.window, "Uncertain");
  assert.equal(raw.observedOn, null);
  assert.equal(raw.evidence.camp.games, 1);
  assert.ok(raw.evidence.camp.averageMinutes > 0);
  assert.match(raw.nextStep, /short sample/);
  const saved = x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l))));
  hideAbility(saved.players[id]);
  assert.deepEqual(x.campReadiness(saved, id), raw);
});

test("an NHL role requires attributable, recent NHL minutes; goalies use separate workload", async () => {
  const x = await load();
  const l = fresh(x);
  l.date = "2027-01-10";
  const roster = x.roster(l, l.user);
  const p = roster.find((p) => p.position !== "G"),
    goalie = roster.find((p) => p.position === "G");
  const other = l.clubs.find((c) => c.id !== l.user).id;

  l.stats[p.id] = stint(x, l, 5, { games: 20, minutes: 14, club: other });
  assert.equal(x.campReadiness(l, p.id).window, "Uncertain");
  l.stats[p.id] = stint(x, l, 5, { games: 20, minutes: 5 });
  assert.equal(x.campReadiness(l, p.id).window, "Uncertain");
  l.stats[p.id] = stint(x, l, 5, { games: 20, minutes: 14, date: "2027-01-11" });
  assert.equal(x.campReadiness(l, p.id).window, "Uncertain");
  l.stats[p.id] = stint(x, l, 5, { games: 20, minutes: 14 });
  const read = x.campReadiness(l, p.id);
  assert.equal(read.window, "NHL role observed");
  assert.equal(read.observedOn, l.date);
  assert.equal(read.reviewOn, null);
  l.stats[goalie.id] = stint(x, l, 5, { games: 10, minutes: 54, shots: 149 });
  assert.equal(x.campReadiness(l, goalie.id).window, "Uncertain");
  l.stats[goalie.id] = stint(x, l, 5, { games: 10, minutes: 54, shots: 190 });
  assert.equal(x.campReadiness(l, goalie.id).window, "NHL role observed");

  hideAbility(p);
  assert.deepEqual(x.campReadiness(l, p.id), read);
  assert.equal(x.campReadiness({ ...l, user: other }, p.id).window, "Uncertain");
});

test("strong AHL exposure gives a dated camp review only to signed NHL players", async () => {
  const x = await load();
  const l = fresh(x);
  const p = x.roster(l, l.user, "minors").find((p) => p.position !== "G" && p.contract);
  l.date = "2027-03-12";
  l.affiliate.stats[p.id] = stint(x, l, 12, { games: 21, minutes: 15, date: "2027-03-08" });
  const before = x.campReadiness(l, p.id);
  assert.equal(before.window, "Next camp");
  assert.equal(before.observedOn, "2027-03-08");
  assert.equal(before.reviewOn, "2027-09-20");
  assert.match(before.nextStep, /Confirm availability and roster room/);

  const camp = { ...l, season: 2027, phase: "Training camp", date: "2027-09-20" };
  assert.equal(x.campReadiness(camp, p.id).window, "This camp");
  assert.equal(x.campReadiness({ ...camp, date: "2028-03-09" }, p.id).window, "Uncertain");

  p.status = "affiliate";
  p.clubId = null;
  p.ahlDeal = { clubId: l.user, salary: 75_000, through: l.season };
  p.contract = null;
  const farmOnly = x.campReadiness(l, p.id);
  assert.equal(farmOnly.window, "Uncertain");
  assert.match(farmOnly.nextStep, /does not permit an NHL recall/);
});

test("only eligible prospects with recent dated club scout looks receive a scouting next step", async () => {
  const x = await load();
  const l = fresh(x);
  l.date = "2027-06-10";
  const p = Object.values(l.players).find((p) => p.status === "pool" && p.birth <= "2009-09-15");
  l.scouting.knowledge[p.id] = 86;
  assert.equal(x.campReadiness(l, p.id).nextStep, null);

  const scouting = (date, looks) =>
    (l.scouting.views = {
      [p.id]: { scout: [date, date, 86, 98, 0, looks, 90, 86] },
    });
  scouting("2026-12-01", 3);
  assert.equal(x.campReadiness(l, p.id).nextStep, null);
  scouting("2027-06-11", 3);
  assert.equal(x.campReadiness(l, p.id).nextStep, null);
  scouting("2027-05-29", 1);
  assert.equal(x.campReadiness(l, p.id).nextStep, null);
  scouting("2027-05-29", 3);
  const read = x.campReadiness(l, p.id);
  assert.equal(read.window, "Uncertain");
  assert.equal(read.observedOn, "2027-05-29");
  assert.deepEqual(read.evidence.scouting, { date: "2027-05-29", looks: 3 });
  assert.match(read.nextStep, /another viewing/);
  hideAbility(p);
  assert.deepEqual(x.campReadiness(l, p.id), read);
  p.estimatedBirth = true;
  assert.equal(x.campReadiness(l, p.id).nextStep, null);
  delete p.estimatedBirth;
  p.status = "rights";
  p.clubId = l.user;
  assert.match(x.campReadiness(l, p.id).nextStep, /rights and eligibility/);
  p.clubId = l.clubs.find((c) => c.id !== l.user).id;
  assert.equal(x.campReadiness(l, p.id).nextStep, null);
});

test("a future watchlist review uses the confirmed draft season without offering an NHL forecast", async () => {
  const x = await load(),
    l = fresh(x);
  const p = Object.values(l.players).find((p) => p.status === "pool" && !p.real);
  p.birth = "2010-03-01";
  delete p.estimatedBirth;
  l.scouting.list = [p.id];
  const read = x.campReadiness(l, p.id);
  assert.equal(read.window, "Uncertain");
  assert.equal(read.confidence, null);
  assert.equal(read.reviewOn, x.seasonDates(2026).camp);
  assert.match(read.nextStep, /2028 draft/);
  assert.deepEqual(x.campReadiness(JSON.parse(JSON.stringify(l)), p.id), read);
  hideAbility(p);
  assert.deepEqual(x.campReadiness(l, p.id), read);
  p.estimatedBirth = true;
  assert.equal(x.campReadiness(l, p.id).reviewOn, null);
  delete p.estimatedBirth;
  l.season = 2027;
  l.date = "2027-10-07";
  assert.equal(x.campReadiness(l, p.id).reviewOn, null);
});

test("saved deployment uses exact time before rounding NHL and affiliate minutes", async () => {
  const x = await load(),
    l = fresh(x);
  l.date = "2027-01-10";
  const p = x.roster(l, l.user).find((q) => q.position !== "G");
  const read = () => x.campReadiness(x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l)))), p.id);
  for (const [book, games, minutes, window] of [
    [l.stats, 10, 10, "NHL role observed"],
    [l.affiliate.stats, 15, 13, "Next camp"],
  ]) {
    const line = (book[p.id] = stint(x, l, 5, { games, minutes }));
    line.toi -= 1;
    line.stints[0][4] -= 1;
    assert.equal(read().window, "Uncertain");
    line.toi += 1;
    line.stints[0][4] += 1;
    assert.equal(read().window, window);
    delete book[p.id];
  }
});
test("saved goalie stints cannot count more goals against than shots", async () => {
  const x = await load(),
    l = fresh(x);
  l.date = "2027-01-10";
  const p = x.roster(l, l.user).find((q) => q.position === "G");
  const line = (l.stats[p.id] = stint(x, l, 5, { games: 8, minutes: 54, shots: 160 }));
  const read = () => x.campReadiness(x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l)))), p.id);
  line.ga = line.stints[0][8] = 161;
  assert.equal(read().evidence.nhl, null);
  assert.equal(read().window, "Uncertain");
  line.ga = line.stints[0][8] = 15;
  assert.equal(read().window, "NHL role observed");
});
