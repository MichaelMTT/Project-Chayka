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
