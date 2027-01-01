const { test } = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
const { openCohorts } = require(root + "cohorts.mts");
const { scoutDay } = require(root + "scouting.mts");
const { createLeague, defaultConfig } = require(root + "create.mts");
const { availableAtDraft } = require(root + "draftEligibility.mts");
const { draftEvidence } = require(root + "draftEvidence.mts");
const { advance } = require(root + "season.mts");
const { checkLeague } = require(root + "storage.mts");
const { appearance } = require(root + "appearances.mts");
const {
  conductDraftInterview: interview,
  draftInterviews: read,
  draftInterviewDay: delegate,
  draftInterviewReservations,
  setDraftInterviewMode: setMode,
} = require(root + "draftInterviews.mts");
const { previewEngine } = require("../../src/renderer/sim/engine/preview.mts");

function fixture() {
  const l = createLeague({
    ...defaultConfig(),
    seed: 2851,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    floor: 0,
  });
  l.phase = "Draft";
  l.date = l.season + 1 + "-06-01";
  const pool = Object.values(l.players).filter((p) => availableAtDraft(l, p));
  assert.ok(pool.length >= 6);
  return { l, pool };
}

test("manual interviews are optional, allow one appointment per day and cap at four per draft", () => {
  const { l, pool } = fixture();
  assert.equal(read(l).mode, "delegated");
  assert.equal(read(l).open, true);
  assert.equal(read(l).remaining, 4);
  assert.ok(read(l).playerIds.includes(pool[0].id));
  const tooYoung = Object.values(l.players).find((p) => !availableAtDraft(l, p));
  assert.throws(() => interview(l, tooYoung.id, "role"), /eligible prospect/);
  assert.throws(() => interview(l, pool[0].id, "invalid"), /question/);
  let n = setMode(l, "manual");
  assert.equal(setMode(n, "manual"), n);
  for (let i = 0; i < 4; i++) {
    const input = JSON.stringify(n);
    const next = interview(n, pool[i].id, "coaching");
    assert.equal(JSON.stringify(n), input);
    assert.equal(next.rng, n.rng);
    assert.equal(read(next).reports.at(-1).mode, "manual");
    assert.equal(read(next).reports.length, i + 1);
    assert.throws(() => interview(next, pool[i + 1].id, "role"), /today|used all/);
    n = { ...next, date: n.season + 1 + "-06-0" + (i + 2) };
    if (i === 0) assert.throws(() => interview(n, pool[i].id, "adversity"), /already interviewed/);
  }
  assert.equal(read(n).remaining, 0);
  assert.throws(() => interview(n, pool[4].id, "role"), /used all/);
  const pastClose = { ...n, date: n.season + 1 + "-06-08" };
  assert.equal(read(pastClose).open, false);
  assert.equal(read(pastClose).reports.length, 4);
});

test("default delegation waits until June 4, consumes the same budget, and follows named scout constraints", async () => {
  const { l, pool } = fixture();
  l.scouting.list = pool.slice(0, 6).map((p) => p.id);
  l.date = l.season + 1 + "-06-02";
  const before = await advance(l, previewEngine, "day");
  assert.equal(read(before.league).reports.length, 0);
  let n = (await advance(before.league, previewEngine, "day")).league;
  assert.equal(read(n).reports[0].playerId, pool[0].id);
  assert.equal(read(n).reports[0].mode, "delegated");
  delegate(n);
  assert.equal(read(n).reports.length, 1);
  n.date = n.season + 1 + "-06-05";
  n = interview(n, pool[1].id, "role");
  delegate(n);
  assert.equal(read(n).reports.length, 2);
  const busy = structuredClone(n);
  busy.date = n.season + 1 + "-06-06";
  for (const scout of busy.staff.filter((s) => s.clubId === busy.user && s.role === "Scout"))
    busy.scouting.assigned[scout.id] = "Everywhere";
  assert.throws(() => interview(busy, pool[2].id, "role"), /scout free/);
  delegate(busy);
  assert.equal(read(busy).reports.length, 2);
  while (read(n).remaining > 0) {
    n = (await advance(n, previewEngine, "day")).league;
    assert.ok(n.date <= n.season + 1 + "-06-07");
  }
  assert.deepEqual(
    read(n).reports.map((r) => r.playerId),
    pool.slice(0, 4).map((p) => p.id),
  );
});

test("manual and delegated interviews use the same observations; private attributes and RNG stay unread", () => {
  const { l, pool } = fixture();
  l.date = l.season + 1 + "-06-04";
  const p = pool[0];
  l.scouting.list = [p.id];
  const scouts = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  assert.ok(scouts.length >= 2);
  for (const scout of scouts) scout.rating = 98;
  l.scouting.views = {
    [p.id]: Object.fromEntries(scouts.map((s) => [s.id, [l.date, l.date, 70, 88, 0, 1, 95, 80]])),
  };
  appearance(p, l.season, l.season + "-10-01", "OHL", "Saginaw Spirit", [1, 1]);
  for (const field of ["ratings", "potential", "personality", "leadership", "intangibles"])
    Object.defineProperty(p, field, {
      get() {
        throw Error("Read private " + field);
      },
    });
  const { rng } = l;
  delegate(l);
  assert.equal(l.rng, rng);
  const report = read(l).reports[0];
  assert.equal(report.confidence, "Moderate");
  assert.match(report.evidence, /recent scout reports, 1 recorded appearance/);
  assert.match(report.note, /^Simulated interview impression:/);
  const before = { ...l, draftInterviewBook: undefined };
  assert.deepEqual(read(interview(before, p.id, report.topic)).reports[0], {
    ...report,
    mode: "manual",
  });
  assert.throws(() => interview(l, p.id, report.topic), /today/);
  assert.equal(read(setMode(l, "manual")).reports.length, 1);
});

test("a confirmed real prospect has no fabricated quote and old saves keep club-private reports", () => {
  const { l, pool } = fixture();
  const evidence = draftEvidence[0];
  l.season = 2026;
  l.date = "2027-06-01";
  const p = pool[0];
  Object.assign(p, {
    real: true,
    name: evidence.name,
    birth: evidence.birth,
    worldOrigin: { id: "person/" + evidence.key, league: evidence.league, team: evidence.team },
  });
  delete p.estimatedBirth;
  const legacy = checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(legacy.draftInterviewBook, undefined);
  assert.equal(read(legacy).remaining, 4);
  const n = interview(legacy, p.id, "adversity");
  const saved = checkLeague(JSON.parse(JSON.stringify(n)));
  const report = read(saved).reports[0];
  assert.deepEqual(report, read(n).reports[0]);
  assert.match(report.note, /^No verified interview response or character assessment/);
  assert.equal(report.confidence, "Low");
  const anotherClub = saved.clubs.find((club) => club.id !== saved.user).id;
  assert.equal(read({ ...saved, user: anotherClub }).reports.length, 0);
  assert.deepEqual(read({ ...saved, date: "2027-07-10", phase: "Free agency" }).reports, [report]);
  assert.deepEqual(
    read({ ...saved, date: "2027-09-10", season: 2027, phase: "Training camp" }).reports,
    [report],
  );
});

test("observed placement steers delegation when there is no shortlist", () => {
  const { l, pool } = fixture();
  l.date = l.season + 1 + "-06-04";
  const scout = l.staff.find((s) => s.role === "Scout" && s.clubId === l.user);
  const clubs = l.clubs.map((c) => c.id);
  l.draft = { order: clubs, made: [] };
  l.picks = [{ id: "pick-test", year: l.season + 1, round: 1, original: clubs[1], owner: l.user }];
  l.scouting.views = Object.fromEntries(
    pool
      .slice(0, 3)
      .map((p, i) => [p.id, { [scout.id]: [l.date, l.date, 70 - i, 90 - i, 0, 1, 73, 75] }]),
  );
  delegate(l);
  assert.equal(read(l).reports[0].playerId, pool[1].id);
});

test("a damaged optional interview record blocks only that club's appointments", () => {
  const { l, pool } = fixture();
  const n = interview(l, pool[0].id, "role");
  n.draftInterviewBook[n.user].reports.push(n.draftInterviewBook[n.user].reports[0]);
  assert.match(read(n).reason, /record is damaged/);
  assert.deepEqual(read(n).reports, []);
  assert.throws(() => setMode(n, "manual"), /record is damaged/);
  assert.throws(() => interview(n, pool[1].id, "role"), /record is damaged/);
  const other = { ...n, user: n.clubs.find((c) => c.id !== n.user).id };
  assert.equal(read(other).remaining, 4);
  assert.ok(read(other).playerIds.includes(pool[1].id));
});

test("a full NHL-rules calendar can hold interviews while the playoffs are still running", async () => {
  const l = createLeague({ ...defaultConfig(), seed: 2852 });
  l.phase = "Playoffs";
  l.date = l.season + 1 + "-06-03";
  const p = Object.values(l.players).find((p) => availableAtDraft(l, p));
  assert.ok(p);
  l.scouting.list = [p.id];
  assert.equal(l.clubs.length, 32);
  assert.equal(l.config.nhlRules, true);
  const { league } = await advance(l, previewEngine, "day");
  assert.equal(league.phase, "Playoffs");
  assert.equal(league.date, l.season + 1 + "-06-04");
  assert.equal(read(league).reports[0].playerId, p.id);
});

function rollingFixture() {
  const initial = fixture().l;
  const l = openCohorts(initial);
  l.phase = "Draft";
  l.date = l.season + 1 + "-06-03";
  const pool = Object.values(l.players).filter((p) => availableAtDraft(l, p));
  l.scouting.list = pool.slice(0, 6).map((p) => p.id);
  // One employed scout per club makes their four-visit capacities observable.
  const kept = new Set();
  l.staff = l.staff.filter((s) => {
    if (s.role !== "Scout") return true;
    if (kept.has(s.clubId)) return false;
    kept.add(s.clubId);
    return true;
  });
  return { l, pool };
}

test("actual calendar uses an interview slot for one scout for both CPU clubs and the user", async () => {
  const { l, pool } = rollingFixture();
  let withInterviews = (await advance(l, previewEngine, "day")).league;
  const outsider = l.clubs.find((c) => c.id !== l.user).id;
  const reports = withInterviews.draftInterviewBook;
  assert.equal(Object.keys(reports).length, 8);
  assert.equal(read(withInterviews).reports.length, 1);
  assert.equal(reports[outsider].reports.length, 1);
  assert.equal(reports[outsider].reports[0].mode, "delegated");
  assert.ok(
    withInterviews.draftVisits.clubs[outsider].players[reports[outsider].reports[0].playerId],
  );
  assert.notDeepEqual(read(withInterviews).reports, reports[outsider].reports);
  const legacy = structuredClone(withInterviews);
  for (const book of Object.values(legacy.draftInterviewBook))
    for (const r of book.reports) delete r.visitDate;
  withInterviews = checkLeague(JSON.parse(JSON.stringify(withInterviews)));
  const advanced = (await advance(withInterviews, previewEngine, "day")).league;
  const noDebit = (await advance(legacy, previewEngine, "day")).league;
  const userVisits = (career) =>
    Object.values(career.scouting.views)
      .flatMap(Object.values)
      .filter((v) => v[0] === career.date).length;
  const cpuVisits = (career, clubId) =>
    Object.values(career.draftVisits.clubs[clubId].players).filter((v) => v[0] === career.date)
      .length;
  assert.equal(userVisits(advanced), 3);
  assert.equal(userVisits(noDebit), 4);
  for (const c of l.clubs.filter((club) => club.id !== l.user)) {
    const employed = withInterviews.staff.filter((s) => s.clubId === c.id && s.role === "Scout");
    assert.equal(cpuVisits(advanced, c.id), employed.length * 4 - 1);
    assert.equal(cpuVisits(noDebit, c.id), employed.length * 4);
  }
  const saved = structuredClone(advanced);
  scoutDay(advanced);
  delegate(advanced);
  assert.deepEqual(advanced, saved);
  assert.equal(advanced.rng, noDebit.rng);
  const summer = (await advance(advanced, previewEngine, "week")).league;
  for (const book of Object.values(summer.draftInterviewBook)) {
    assert.equal(book.reports.length, 4);
    assert.equal(new Set(book.reports.map((r) => r.playerId)).size, 4);
  }
  assert.equal(read(summer).reports[3].playerId, pool[3].id);
});

test("manual visit debits only its own club and CPU clubs without staff or evidence cannot interview", () => {
  const { l, pool } = rollingFixture();
  const [unstaffed, unseen, staffed] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  l.staff = l.staff.filter((s) => s.clubId !== unstaffed || s.role !== "Scout");
  l.date = l.season + 1 + "-06-04";
  scoutDay(l);
  l.draftVisits.clubs[unseen].players = {};
  const manual = interview(l, pool[0].id, "role");
  const rng = manual.rng;
  delegate(manual);
  assert.equal(manual.rng, rng);
  assert.equal(read(manual).reports[0].mode, "manual");
  assert.equal(manual.draftInterviewBook[unstaffed], undefined);
  assert.equal(manual.draftInterviewBook[unseen], undefined);
  const appointment = manual.draftInterviewBook[staffed].reports[0];
  const oldClub = manual.user;
  manual.date = l.season + 1 + "-06-05";
  assert.equal(draftInterviewReservations(manual).get(oldClub), read(manual).reports[0].scoutId);
  assert.equal(draftInterviewReservations(manual).get(staffed), appointment.scoutId);
  const switchClub = { ...manual, user: unseen };
  assert.deepEqual(read(switchClub).reports, []);
  assert.equal(draftInterviewReservations(switchClub).get(unseen), undefined);
  assert.equal(
    draftInterviewReservations(switchClub).get(oldClub),
    read(manual).reports[0].scoutId,
  );
  switchClub.staff = switchClub.staff.filter((s) => s.id !== appointment.scoutId);
  assert.equal(draftInterviewReservations(switchClub).get(staffed), undefined);
});
