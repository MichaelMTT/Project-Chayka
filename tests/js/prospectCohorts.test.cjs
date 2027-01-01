const test = require("node:test"),
  assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...[
    "draftEligibility",
    "cohorts",
    "prospectBoard",
    "prospectRanks",
    "pickMarket",
    "collegeData",
    "collegeEntry",
    "create",
    "core",
    "scouting",
    "season",
    "market",
    "rosterDirectory",
    "hockeyWorld",
    "storage",
    "worldWatch",
    "size",
    "scoutViews",
  ].map((n) => require(f + n + ".mts")),
);
function base() {
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 53,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    floor: 0,
  });
  l.realCompetitions = true;
  l.config.nhlRules = true;
  return l;
}
const fixture = () => x.openCohorts(base());
const find = (l, name) => Object.values(l.players).find((p) => p.name === name);
const reload = (l) => x.openCohorts(x.checkLeague(JSON.parse(JSON.stringify(l))));
test("Draft cutoff and evidence, no silent rights or age inference", () => {
  const l = fixture();
  assert.equal(x.firstDraft("2008-09-15"), 2026);
  assert.equal(x.firstDraft("2008-09-16"), 2027);
  assert.equal(x.firstDraft("2008-02-30"), null);
  const board = x.prospectBoard(l, 2027, true);
  for (const name of ["Landon DuPont", "Sammy Nelson", "Dima Zhilkin", "Max Calce"]) {
    const rows = board.filter((x) => x.name === name);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].eligibility, "eligible");
    const p = l.players[rows[0].id];
    assert.equal(x.sizeText(x.sizeOf(l, p)), "Unknown");
    assert.ok(x.canTalk(l, p, l.user));
    assert.equal(x.eligibilityFor(l, { ...p, estimatedBirth: true }, 2027), "unknown");
    assert.equal(x.eligibilityFor(l, { ...p, worldOrigin: undefined }, 2027), "unknown");
    assert.equal(x.eligibilityFor(l, { ...p, clubId: l.user }, 2027), "ineligible");
  }
  assert.equal(board.find((r) => r.name === "Caleb Malhotra").eligibility, "ineligible");
  assert.equal(board.filter((r) => r.eligibility === "unknown").length, 4577);
  const young = find(l, "Maddox Schultz");
  assert.equal(x.eligibilityFor(l, young, 2027), "watchlist-only");
  assert.equal(x.eligibilityFor(l, young, 2028), "eligible");
  assert.equal(x.prospects(l).includes(young), false);
  assert.equal(x.openCohorts(l), l);
  assert.equal(Object.keys(reload(l).players).length, Object.keys(l.players).length);
});
test("Kelowna underage prospect keeps one identity through the 2029 draft window", () => {
  const l = fixture(),
    p = find(l, "Madden Daneault");
  assert.equal(x.firstDraft(p.birth), 2029);
  assert.equal(x.prospectDraftYear(l, p), 2029);
  assert.equal(x.draftLabel(l, p), "2029 draft");
  assert.equal(x.draftLabel(l, { ...p, estimatedBirth: true }), "Draft year unknown");
  assert.equal(x.prospectDraftYear(l, { ...p, estimatedBirth: true }), null);
  assert.equal(x.prospectDraftYear(l, { ...p, clubId: l.user }), null);
  assert.equal(x.prospectDraftYear(l, find(l, "Maddox Schultz")), 2028);
  assert.equal(x.prospectDraftYear(l, find(l, "Landon DuPont")), 2027);
  assert.equal(p.worldOrigin.team, "Kelowna Rockets");
  assert.equal(p.drafted, null);
  assert.equal(p.estimatedRating, true);
  for (const year of [2027, 2028, 2029]) {
    const rows = x.prospectBoard(l, year).filter((row) => row.name === p.name);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, p.id);
    assert.equal(rows[0].eligibility, year === 2029 ? "eligible" : "watchlist-only");
  }
  assert.ok(!x.prospects(l).includes(p));
  const again = reload(l);
  assert.deepEqual(
    Object.values(again.players)
      .filter((v) => v.name === p.name)
      .map((v) => v.id),
    [p.id],
  );
  again.season = 2028;
  again.date = "2028-10-01";
  assert.ok(x.prospects(again).some((v) => v.id === p.id));
});
test("A rolling save predating Kelowna intake adds only the missing identity once", () => {
  const l = fixture(),
    original = find(l, "Madden Daneault");
  delete l.players[original.id];
  const known = find(l, "Landon DuPont");
  l.scouting.knowledge[known.id] = 15;
  const prior = JSON.stringify(l);
  const migrated = x.openCohorts(l);
  assert.equal(JSON.stringify(l), prior);
  assert.equal(migrated.rng, l.rng);
  assert.equal(migrated.serial, l.serial + 1);
  assert.equal(migrated.scouting.knowledge[known.id], 15);
  assert.equal(migrated.players[known.id], known);
  assert.equal(Object.keys(migrated.players).length, Object.keys(l.players).length + 1);
  assert.equal(find(reload(migrated), "Madden Daneault").id, find(migrated, "Madden Daneault").id);
  assert.equal(x.openCohorts(migrated), migrated);
  const live = { ...l, draft: { made: [], order: [] } };
  assert.equal(x.openCohorts(live), live);
  const late = { ...l, season: 2029 };
  assert.equal(x.openCohorts(late), late);
});
test("Career links survive league change, provider alias and save without duplicate listings", () => {
  const l = fixture();
  const calce = find(l, "Max Calce"),
    zhilkin = find(l, "Dima Zhilkin");
  const entries = ["DEL", "OHL", "WHL"].map(x.missing);
  const original = x.directory(entries, l).filter((e) => e.field);
  for (const e of original) for (const c of e.field.clubs) c.players = [];
  original[0].field.clubs
    .find((c) => c.name === "Adler Mannheim")
    .players.push({ ...calce, id: "person/1", name: "Max Penkin" });
  original[1].field.clubs
    .find((c) => c.name === "Saginaw Spirit")
    .players.push({ ...zhilkin, id: "person/2", name: "Dimian Zhilkin", position: "RW" });
  for (const [date, club] of [
    ["2026-11-23", "Adler Mannheim"],
    ["2026-11-24", "Brantford Bulldogs"],
  ]) {
    const n = reload({ ...l, date });
    const all = x
      .directory(original, n)
      .filter((e) => e.field)
      .flatMap((e) => e.field.clubs.flatMap((c) => c.players.map((p) => [c.name, p])));
    assert.deepEqual(
      all.filter(([, p]) => /Max (Penkin|Calce)/.test(p.name)).map(([t, p]) => [t, p.id]),
      [[club, calce.id]],
    );
    assert.equal(
      all.filter(([, p]) => p.birth === zhilkin.birth && p.name.includes("Zhilkin")).length,
      1,
    );
    assert.equal(x.prospectBoard(n, 2027).find((r) => r.id === calce.id).team, club);
  }
});
test("Shortlist and observed rank survive July and camp; private ratings cannot change saved rank", () => {
  const l = fixture(),
    p = find(l, "Landon DuPont"),
    q = find(l, "Sammy Nelson"),
    future = find(l, "Maddox Schultz");
  l.scouting.list = [p.id, future.id, q.id];
  assert.deepEqual(x.rankListed(l, q.id, 0).scouting.list, [q.id, future.id, p.id]);
  assert.ok(x.sortListed(l).scouting.list.includes(future.id));
  l.scouting.knowledge[p.id] = 44;
  assert.equal(x.prospectBoard(l, 2027).find((r) => r.id === p.id).orgRank, null);
  x.watch(l, p, "s1", 74, 44);
  const saved = x.prospectBoard(l, 2027);
  assert.equal(saved.find((r) => r.id === p.id).orgRank, 1);
  assert.equal(saved.find((r) => r.id === q.id).confidence, null);
  assert.equal(x.selectProspectRanks(saved, 2027, "public-top-100").length, 0);
  p.potential = 99;
  p.ratings.shooting = 1;
  q.potential = 1;
  assert.deepEqual(x.prospectBoard(l, 2027), saved);
  l.phase = "Free agency";
  l.date = "2027-07-01";
  x.afterDraft(l);
  x.carryReports(l);
  assert.equal(p.status, "pool");
  assert.ok(x.canTalk(l, p, l.user));
  assert.ok(l.scouting.views[p.id]);
  assert.equal(x.prospectBoard(reload(l), 2028).find((r) => r.id === p.id).orgRank, 1);
});
test("A future assignment during July saves evidence without revealing true ability", () => {
  let l = fixture();
  const p = find(l, "Maddox Schultz");
  l.phase = "Free agency";
  l.date = "2027-07-01";
  const staff = x.scoutsFor(l)[0];
  l = x.updateWatch(l, x.proTarget(l, p), "assign", staff.id);
  for (let i = 0; i < 3; i++) {
    x.scoutDay(l);
    l.date = x.addDays(l.date, 1);
  }
  assert.equal(l.worldWatch[0].visits, 3);
  assert.ok(l.scouting.views[p.id][staff.id]);
  assert.equal(x.prospectBoard(l, 2028).find((r) => r.id === p.id).orgRank, 1);
});
test("Direct draft action cannot select a future player, and a valid pick stays unique", () => {
  const l = fixture(),
    young = find(l, "Maddox Schultz"),
    p = find(l, "Sammy Nelson");
  l.phase = "Draft";
  l.date = x.seasonDates(l.season).draft;
  x.openDraft(l);
  l.user = x.onClock(l).clubId;
  const n = x.runDraft(l);
  const target = x.prospects(n).find((v) => v.id === p.id);
  assert.ok(target);
  assert.throws(() => x.draftPlayer(n, young.id));
  const chosen = reload(x.draftPlayer(n, target.id));
  assert.equal(chosen.players[target.id].status, "rights");
  assert.equal(x.eligibilityFor(chosen, chosen.players[target.id], 2028), "ineligible");
  assert.equal(Object.values(chosen.players).filter((v) => v.id === p.id).length, 1);
});

test("July releases only age-outs, never disputed ownership or unknown eligibility", () => {
  const l = fixture();
  const [held, unknown, aged] = x.prospects(l).filter((p) => !p.real);
  held.clubId = l.user;
  unknown.estimatedBirth = true;
  aged.birth = "2005-01-01";
  l.phase = "Free agency";
  x.afterDraft(l);
  assert.equal(held.status, "pool");
  assert.equal(unknown.status, "pool");
  assert.equal(aged.status, "free");
});

test("CPU and GM pick context ignores future cohorts and draft-ineligible watches", () => {
  const l = fixture();
  const active = x.prospects(l);
  assert.deepEqual(x.draftEvidence(l, l.user)().board, []);
  const players = Object.fromEntries(
    active.map((p) => [p.id, [l.date, l.date, 55, 72, 0, 2, 75, 40]]),
  );
  l.draftVisits = { year: 2027, date: l.date, clubs: { [l.user]: { cursor: 0, players } } };
  for (const p of active) {
    Object.defineProperty(p, "ratings", {
      get() {
        throw Error("Private attributes read");
      },
    });
    Object.defineProperty(p, "potential", {
      get() {
        throw Error("Private potential read");
      },
    });
  }
  const snapshot = x.draftEvidence(l, l.user)();
  assert.equal(snapshot.board.length, active.length);
  for (const p of Object.values(l.players))
    if (p.status === "pool" && !active.includes(p)) delete l.players[p.id];
  assert.deepEqual(x.draftEvidence(l, l.user)().board, snapshot.board);
});
