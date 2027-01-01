const test = require("node:test"),
  assert = require("node:assert/strict");
const x = Object.assign(
  {},
  ...[
    "create",
    "core",
    "collegePath",
    "collegeData",
    "cohorts",
    "storage",
    "market",
    "season",
    "draftEligibility",
    "hockeyWorld",
    "rosterDirectory",
    "worldWatch",
  ].map((n) => require("../../src/renderer/sim/franchise/" + n + ".mts")),
);
const { previewEngine } = require("../../src/renderer/sim/engine/preview.mts");
function fixture() {
  const l = x.openCohorts({
    ...x.createLeague({
      ...x.defaultConfig(),
      seed: 27953,
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      floor: 0,
    }),
    realCompetitions: true,
  });
  l.phase = "Training camp";
  l.season = 2027;
  l.date = "2027-09-20";
  return l;
}
const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
test("camp adds dated fictional entrants without rerolling, promoting or duplicating an identity", async () => {
  const l = fixture();
  l.season = 2026;
  l.phase = "Free agency";
  l.date = x.addDays(x.seasonDates(2026).camp, -1);
  l.history = [{ year: l.season, awards: [], standings: l.clubs.map((c) => ({ clubId: c.id })) }];
  const next = (await x.advance(l, previewEngine, "day")).league;
  const enrolled = x.collegeProspects(next);
  assert.ok(enrolled.length);
  assert.deepEqual(x.collegeProspects(l), []);
  const jr = x.directory([x.missing("USHL")], next).find((e) => e.name === "USHL");
  assert.ok(jr?.field);
  for (const { player, school, team } of enrolled) {
    assert.equal(x.destination(l, l.players[player.id]).league, "USHL");
    assert.equal(player.real, undefined);
    assert.equal(x.destination(next, player).team, team);
    assert.ok(x.D1.some((r) => r.school === school && r.team === team));
    assert.ok(!jr.field.clubs.some((c) => c.players.some((r) => r.link?.player === player.id)));
    assert.ok(x.canTalk(next, player, next.user));
  }
  const saved = reload(next),
    before = JSON.stringify(saved);
  x.enrollJuniors(saved);
  assert.equal(JSON.stringify(saved), before);
  assert.deepEqual(x.collegeProspects(saved), JSON.parse(JSON.stringify(enrolled)));
});
test("NHL ownership follows the trade, college enrollment ends at the entry contract", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const { player: p, team } = x.collegeProspects(l)[0];
  const other = l.clubs.find((c) => c.id !== l.user).id;
  Object.assign(p, {
    status: "rights",
    drafted: { year: 2027, round: 3, overall: 24, clubId: other },
    clubId: other,
  });
  assert.ok(x.canTalk(l, p, l.user));
  p.clubId = l.user;
  assert.equal(x.campus(l, p).team, team);
  assert.ok(x.canTalk(l, p, other));
  assert.equal(x.canTalk(l, p, l.user), null);
  x.sign(l, p, l.user, { salary: 975000, years: 3 });
  assert.equal(p.status, "minors");
  assert.equal(p.drafted.clubId, other);
  assert.equal(p.collegePath.left, l.date);
  assert.equal(x.campus(l, p), undefined);
  assert.ok(!x.collegeProspects(reload(l)).some((row) => row.player.id === p.id));
});
test("draft age-out alone does not end school; a pro stint with no games still does", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const p = x.collegeProspects(l)[0].player;
  l.phase = "Free agency";
  l.season = 2028;
  l.date = "2029-07-01";
  x.afterDraft(l);
  assert.equal(p.status, "free");
  assert.ok(x.campus(l, p));
  assert.equal(x.eligibilityFor(l, p, 2030), "ineligible");
  assert.equal(x.campus({ ...l, season: 2031 }, p), undefined);
  assert.equal(x.destination({ ...l, season: 2031 }, p), undefined);
  for (const key of Object.keys(p.ratings))
    if (typeof p.ratings[key] === "number") p.ratings[key] = 55;
  l.date = "2030-07-01";
  l.season = 2029;
  const n = x.signAffiliate(l, p.id),
    q = n.players[p.id];
  assert.equal(q.collegePath.left, l.date);
  assert.equal(p.collegePath.left, undefined);
  delete q.ahlDeal;
  q.status = "free";
  assert.equal(x.campus(n, q), undefined);
});
test("real, uncertain, professional and out-of-window identities cannot be inferred as students", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const p = x.collegeProspects(l)[0].player;
  for (const patch of [
    { real: true },
    { estimatedBirth: true },
    { birth: "2009-02-29" },
    { birth: "2009-09-02" },
    { birth: "2007-09-01" },
    { contract: {} },
    { ahlDeal: {} },
    { worldOrigin: {} },
    { firstDeal: {} },
    { abroad: {} },
    { appearances: [[2026, "Mestis", "IPK", [5]]] },
  ]) {
    const q = { ...p, collegePath: undefined, ...patch };
    x.enrollJuniors({ ...l, players: { [q.id]: q } });
    assert.equal(q.collegePath, undefined);
  }
  for (const birth of ["2009-09-01", "2007-09-02"]) {
    const q = { ...p, birth, collegePath: undefined };
    x.enrollJuniors({ ...l, players: { [q.id]: q } });
    assert.ok(q.collegePath);
  }
});
test("intake selection leaves every Division I school reachable and preserves earlier choices", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const first = x.collegeProspects(l)[0].player;
  const existing = { ...first.collegePath };
  for (let i = 0; i < 4096; i++) {
    const id = "future-junior-" + i;
    l.players[id] = { ...first, id, collegePath: undefined };
  }
  x.enrollJuniors(l);
  assert.deepEqual(first.collegePath, existing);
  const schools = new Set(
    x
      .collegeProspects(l)
      .filter((r) => r.player.id.startsWith("future-junior-"))
      .map((r) => r.school),
  );
  assert.deepEqual(schools, new Set(x.D1.map((r) => r.school)));
});

test("D3 intake preserves the D1 draw, school identities and career records", () => {
  const {
    campusField,
    campusLine,
    collegeDates,
    collegeRecorder,
  } = require("../../src/renderer/sim/franchise/collegeSeason.mts");
  const l = fixture();
  const before = structuredClone(l);
  const schools = new Set(x.D3.map((p) => p.school));
  assert.ok(x.D1.every((p) => !schools.has(p.school)));
  x.enrollJuniors(l);
  const d1 = x.collegeProspects(l);
  const d3 = x.collegeProspects(l, "NCAA D3");
  assert.deepEqual(
    d1.map((r) => r.player.id),
    ["p387", "p390", "p404", "p411", "p417", "p424", "p426", "p431", "p437", "p455"],
  );
  assert.ok(d3.length);
  assert.equal(l.rng, before.rng);
  assert.deepEqual(Object.keys(l.players), Object.keys(before.players));
  const directory = x.directory([x.missing("USHL")], l);
  const ushl = directory.find((e) => e.name === "USHL").field.clubs.flatMap((c) => c.players);
  assert.ok(
    directory.find((e) => e.id === "local-d3").coverage.startsWith(d3.length + " career prospects"),
  );
  const control = structuredClone(l);
  for (const { player, school, team } of d3) {
    assert.ok(x.D3.some((row) => row.school === school && row.team === team));
    assert.equal(x.destination(l, player).league, "NCAA D3");
    assert.ok(!ushl.some((r) => r.link?.player === player.id));
    delete control.players[player.id].collegePath;
    assert.deepEqual(control.players[player.id], before.players[player.id]);
  }
  assert.deepEqual(campusField(l), campusField(control));
  const opened = reload(l);
  x.enrollJuniors(opened);
  assert.deepEqual(x.collegeProspects(opened, "NCAA D3"), JSON.parse(JSON.stringify(d3)));
  opened.phase = "Regular season";
  opened.database = { "local-d1": "full" };
  opened.date = collegeDates(l.season)[0];
  collegeRecorder()(opened);
  for (const { player } of x.collegeProspects(opened, "NCAA D3")) {
    assert.equal(campusLine(opened, player), undefined);
    assert.deepEqual(player.appearances, before.players[player.id].appearances);
    assert.equal(x.campus({ ...opened, season: 2031 }, player), undefined);
  }
});

test("D3 never enrolls a real or ineligible junior and a professional deal ends enrollment", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const p = x.collegeProspects(l, "NCAA D3")[0].player;
  for (const patch of [
    { real: true },
    { estimatedBirth: true },
    { worldOrigin: {} },
    { birth: "2009-09-02" },
    { birth: "2007-09-01" },
    { contract: {} },
    { ahlDeal: {} },
    { appearances: [[2026, "Mestis", "IPK", [5]]] },
  ]) {
    const q = { ...p, collegePath: undefined, ...patch };
    x.enrollJuniors({ ...l, players: { [q.id]: q } });
    assert.equal(q.collegePath, undefined);
  }
  Object.assign(p, {
    status: "rights",
    drafted: { year: 2027, round: 4, overall: 27, clubId: l.user },
    clubId: l.user,
  });
  assert.equal(x.campus(l, p).league, "NCAA D3");
  assert.equal(x.canTalk(l, p, l.user), null);
  x.sign(l, p, l.user, { salary: 975000, years: 3 });
  assert.equal(p.collegePath.left, l.date);
  assert.equal(x.campus(l, p), undefined);
  assert.ok(!x.collegeProspects(reload(l), "NCAA D3").some((r) => r.player.id === p.id));
});

test("a fictional college free agent keeps age-based entry terms through offer and signing", () => {
  for (const league of ["NCAA", "NCAA D3"]) {
    const l = fixture();
    x.enrollJuniors(l);
    const p = x
      .collegeProspects(l, league)
      .find(
        ({ player }) => player.birth.slice(0, 4) === "2008" && player.birth.slice(5) <= "09-15",
      ).player;
    assert.ok(x.canTalk(l, p, l.user));
    l.phase = "Free agency";
    l.date = "2029-07-01";
    l.season = 2028;
    x.afterDraft(l);
    assert.equal(p.status, "free");
    assert.ok(x.campus(l, p));
    assert.equal(x.entryDeal(p, l), true);
    assert.equal(x.talksWith(l, p).ask.years, 3);
    l.season = 2029;
    l.date = "2030-07-01";
    const ask = x.talksWith(l, p).ask;
    assert.equal(ask.years, 2);
    assert.throws(() => x.offerContract(l, p.id, { salary: ask.salary, years: 1 }), /entry deal/);
    assert.throws(
      () => x.offerContract(l, p.id, { salary: x.offerLimit(l, p) + 1, years: 2 }),
      /entry deal/,
    );
    assert.throws(
      () => x.offerContract(l, p.id, { salary: ask.salary, years: 2, twoWay: false }),
      /two-way/,
    );
    const result = x.offerContract(l, p.id, {
      salary: ask.salary,
      years: 2,
      twoWay: true,
      minorSalary: 80000,
    });
    assert.equal(result.reply.answer, "accept");
    const signed = reload(result.league).players[p.id];
    assert.equal(signed.contract.entry, true);
    assert.equal(signed.contract.years, 2);
    assert.equal(signed.status, "minors");
    assert.equal(signed.contract.minorSalary, 80000);
    assert.equal(signed.collegePath.left, l.date);
    assert.ok(x.campus(l, p));
    const cpu = structuredClone(l),
      q = cpu.players[p.id];
    x.sign(cpu, q, cpu.clubs[1].id, { salary: ask.salary, years: 1 });
    assert.equal(q.contract.years, 2);
    assert.equal(q.status, "minors");
    assert.equal(q.collegePath.left, l.date);
  }
});
test("one-way emergency approval cannot consume a two-way college entry deal", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const p = x.collegeProspects(l)[0].player;
  l.phase = "Free agency";
  l.date = "2029-07-01";
  l.season = 2028;
  x.afterDraft(l);
  assert.equal(p.status, "free");
  p.position = "C";
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 55;
  const exclude = new Set(Object.keys(l.players).filter((id) => id !== p.id));
  const fill = x.signSomeone(l, l.user, "C", exclude, "one-way");
  assert.notEqual(fill.id, p.id);
  assert.equal(fill.status, "club");
  assert.equal(fill.contract.years, 1);
  assert.equal(fill.contract.salary, l.config.minimum);
  assert.equal(p.status, "free");
  assert.ok(x.campus(l, p));
});
test("CPU signing a college entry deal does not demote an NHL player to make an AHL opening", () => {
  const l = fixture();
  x.enrollJuniors(l);
  const p = x.collegeProspects(l)[0].player;
  l.phase = "Free agency";
  l.season = 2028;
  l.date = "2029-07-02";
  x.afterDraft(l);
  for (const q of Object.values(l.players))
    if (q !== p && q.status === "free") for (const k of Object.keys(q.ratings)) q.ratings[k] = 55;
  const club = l.clubs.find((c) => c.id !== l.user).id;
  const before = x.roster(l, club).map((q) => q.id);
  l.config.roster = x.payroll(l, club).count;
  l.config.cap *= 2;
  p.position = "C";
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 98;
  x.clubsShop(l, 1, club);
  assert.equal(p.clubId, club);
  assert.equal(p.contract.entry, true);
  assert.equal(p.status, "minors");
  assert.deepEqual(
    x.roster(l, club).map((q) => q.id),
    before,
  );
});
