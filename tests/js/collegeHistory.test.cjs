const test = require("node:test");
const assert = require("node:assert/strict");
const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
const { createLeague, defaultConfig, seasonDates } = load("create");
const { addDays } = load("core");
const { checkLeague } = load("storage");
const { D1 } = load("collegeData");
const { collegeGrade, seedCollege, signCollege } = load("collegeEntry");
const { collegeHistory } = load("collegeHistory");
const { draftEvidence } = load("draftEvidence");
const { afterDraft, openCohorts } = load("cohorts");
const { draftPlayer, onClock, openDraft } = load("scouting");
const { offerContract, trade } = load("market");
const { activeWatch, planWatchRound, proTarget, scoutsFor, updateWatch, visitWorld } =
  load("worldWatch");

const fresh = () => ({
  ...createLeague({
    ...defaultConfig(),
    seed: 221,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    floor: 0,
  }),
  realCompetitions: true,
  date: "2026-12-20",
});
const reload = (l) => checkLeague(JSON.parse(JSON.stringify(l)));

function opening(seeded = true) {
  const l = fresh();
  const club = l.clubs.find((c) => c.id === l.user);
  Object.assign(club, { city: "Vancouver", nickname: "Canucks" });
  const row = D1.find((r) => r.rights?.club === "VAN");
  assert.ok(row);
  return { l: seeded ? seedCollege(l) : l, row };
}
function review(l, row, visits = 3) {
  const target = collegeGrade(l, row).target;
  assert.equal(target.league, "local-d1");
  assert.equal(target.career, false);
  const scout = scoutsFor(l)[0];
  const next = updateWatch(l, target, "assign", scout.id);
  for (let i = 0; i < visits; i++) {
    next.date = addDays(next.date, 1);
    assert.ok(visitWorld(next, scout));
  }
  return { l: next, watch: next.worldWatch.find((w) => w.id === target.id), target, scout };
}
function signature(l, row, tables = {}) {
  const result = signCollege({ ...l, date: "2026-12-30" }, row, tables, 1025000);
  return { l: result.league, p: result.league.players[result.id] };
}

for (const visits of [1, 3]) {
  test(`An opening college signing archives ${visits} visit(s) without reassigning the scout`, () => {
    const { l, row } = opening();
    const scouted = review(l, row, visits);
    const original = Object.values(scouted.l.players).find(
      (p) => p.worldOrigin?.id === "person/" + row.unsignedId,
    );
    assert.ok(original);
    assert.equal(original.status, "rights");
    assert.equal(collegeHistory(scouted.l, original), undefined);
    if (visits === 3) {
      const range = collegeGrade(scouted.l, row).range;
      assert.match(range, /^\d+[\u2013-]\d+$/);
      assert.equal(scouted.watch.summary, "Projected NHL OVR " + range);
    } else {
      assert.equal(scouted.watch.summary, undefined);
    }
    const { l: signed, p } = signature(scouted.l, row);
    assert.equal(p.id, original.id);
    assert.equal(p.status, "minors");
    assert.equal(p.contract.entry, true);
    assert.equal(p.contract.years, 3);
    assert.equal(p.clubId, signed.user);

    const { scout: _, ...prior } = scouted.watch;
    const expected = { ...prior, unavailable: true, collegePlayer: p.id };
    const archive = collegeHistory(signed, p);
    assert.deepEqual(archive, expected);
    assert.equal(collegeHistory({ ...scouted.l, worldWatch: [expected] }, original), undefined);
    assert.deepEqual(signed.worldWatch, [expected]);
    assert.notEqual(scouted.watch.unavailable, true);
    assert.equal(activeWatch(signed, archive), false);
    assert.deepEqual(planWatchRound(signed), []);
    assert.equal(visitWorld(signed, scouted.scout), false);
    assert.throws(
      () => updateWatch(signed, scouted.target, "assign", scouted.scout.id),
      /archived/,
    );

    const saved = reload(signed);
    assert.deepEqual(collegeHistory(saved, saved.players[p.id]), expected);
    const future = { ...saved, season: 2027, date: "2027-10-01" };
    future.players[p.id].ratings.shooting = 1;
    assert.equal(collegeGrade(future, row), undefined);
    assert.deepEqual(collegeHistory(future, future.players[p.id]), expected);
  });
}

test("The verified fallback opening signing preserves a report before seeding rights", () => {
  const { l, row } = opening(false);
  const scouted = review(l, row);
  const [first, last] = row.name.split(" ");
  const tables = {
    players:
      "game_id,first_name,last_name,birth_date,position\n" +
      [row.unsignedId, first, last, row.birth, "C"].join(","),
  };
  const signed = signature(scouted.l, row, tables);
  assert.equal(collegeHistory(signed.l, signed.p).id, scouted.watch.id);
  assert.equal(collegeHistory(signed.l, signed.p).completed, scouted.watch.completed);
  assert.equal(signed.l.worldWatch.length, 1);
});

test("A trade keeps the original club's college review separate from pro scouting", () => {
  const { l, row } = opening();
  const scouted = review(l, row);
  const original = Object.values(scouted.l.players).find(
    (p) => p.worldOrigin?.id === "person/" + row.unsignedId,
  );
  const pro = {
    ...proTarget(scouted.l, original),
    completed: scouted.watch.completed,
    last: scouted.watch.last,
    visits: 3,
    author: "Career scout",
    summary: "Separate career observation",
  };
  scouted.l.worldWatch.push(pro);
  const { l: signed, p } = signature(scouted.l, row);
  const archive = collegeHistory(signed, p);
  assert.ok(archive);
  assert.deepEqual(
    signed.worldWatch.find((w) => w.career),
    pro,
  );
  const buyer = signed.clubs.find((c) => c.id !== signed.user).id;
  const moved = trade(
    signed,
    {
      id: "college-history-trade",
      date: signed.date,
      clubs: [signed.user, buyer],
      players: [[p.id], []],
      picks: [[], []],
    },
    false,
  );
  assert.equal(moved.players[p.id].clubId, buyer);
  assert.deepEqual(collegeHistory(moved, moved.players[p.id]), archive);
  const receiving = reload({ ...moved, user: buyer });
  assert.equal(collegeHistory(receiving, receiving.players[p.id]), undefined);
});

test("Unverified, stale, or ambiguous NCAA watches cannot attach to a career player", () => {
  const { l, row } = opening();
  const scouted = review(l, row);
  const w = scouted.watch;
  const bad = [
    ["unknown provider key", { id: "magisterial:player:0/" + row.school + "/" + row.position }],
    ["same name and different DOB", { birth: "2007-06-02" }],
    ["missing DOB", { birth: "" }],
    ["different school", { team: "25090", id: row.key + "/25090/" + row.position }],
    ["wrong position", { position: "D", id: row.key + "/" + row.school + "/D" }],
    ["wrong division", { league: "local-d3" }],
    ["expired listing season", { season: 2025, last: "2025-12-23", completed: "2025-12-23" }],
    ["missing visit date", { last: undefined }],
    ["inconsistent completed date", { completed: addDays(w.last, 1) }],
    ["visit after signing", { last: "2026-12-31", completed: "2026-12-31" }],
    ["already unavailable", { unavailable: true }],
  ];
  for (const [label, patch] of bad) {
    const signed = signature({ ...scouted.l, worldWatch: [{ ...w, ...patch }] }, row);
    assert.equal(collegeHistory(signed.l, signed.p), undefined, label);
    assert.ok(!signed.l.worldWatch?.some((watch) => watch.collegePlayer), label);
  }
  const initiallyAmbiguous = signature(
    { ...scouted.l, worldWatch: [w, { ...w, author: "Another scout" }] },
    row,
  );
  assert.equal(collegeHistory(initiallyAmbiguous.l, initiallyAmbiguous.p), undefined);
  assert.ok(initiallyAmbiguous.l.worldWatch.every((watch) => !watch.collegePlayer));
  const signed = signature(scouted.l, row);
  const archive = collegeHistory(signed.l, signed.p);
  const duplicate = { ...signed.l, worldWatch: [archive, { ...archive, author: "Another scout" }] };
  assert.equal(collegeHistory(duplicate, signed.p), undefined);
  const namesake = { ...signed.p, id: "other-person", worldOrigin: undefined };
  const namesakes = { ...signed.l, players: { ...signed.l.players, [namesake.id]: namesake } };
  assert.equal(collegeHistory(namesakes, namesake), undefined);
  assert.deepEqual(collegeHistory(namesakes, signed.p), archive);
  const duplicatePlayer = { ...namesake, worldOrigin: signed.p.worldOrigin };
  const duplicateOrigin = {
    ...signed.l,
    players: { ...signed.l.players, [duplicatePlayer.id]: duplicatePlayer },
  };
  assert.equal(collegeHistory(duplicateOrigin, signed.p), undefined);
});

test("A verified undrafted NCAA watch can follow its exact player through the 2027 draft and signing", () => {
  const evidence = draftEvidence.find((item) => item.name === "Sammy Nelson");
  const row = D1.find((item) => item.key === evidence.key);
  const l = openCohorts(fresh());
  const original = Object.values(l.players).find(
    (p) => p.worldOrigin?.id === "person/" + evidence.key,
  );
  assert.equal(original.status, "pool");
  // Establish the upcoming club's draft order without advancing the scouting
  // snapshot. This models an older directory watch on the exact D1 listing.
  const start = structuredClone(l);
  start.date = seasonDates(start.season).draft;
  start.phase = "Draft";
  openDraft(start);
  const buyer = onClock(start).clubId;
  const scouted = review({ ...l, user: buyer }, { ...row, unsignedId: undefined });
  const draft = {
    ...scouted.l,
    date: start.date,
    phase: start.phase,
    draft: start.draft,
  };
  assert.equal(collegeHistory(draft, original), undefined);
  const rights = draftPlayer(draft, original.id);
  assert.equal(rights.players[original.id].status, "rights");
  rights.date = "2027-07-01";
  rights.phase = "Free agency";
  const accepted = offerContract(rights, original.id, {
    years: 3,
    salary: 1025000,
    twoWay: true,
    minorSalary: 87500,
  });
  assert.equal(accepted.reply.answer, "accept");
  const signed = reload(accepted.league);
  const player = signed.players[original.id];
  assert.equal(player.status, "minors");
  assert.equal(player.drafted.year, 2027);
  assert.equal(player.contract.entry, true);
  const archive = collegeHistory(signed, player);
  assert.equal(archive.id, scouted.watch.id);
  assert.equal(archive.collegePlayer, player.id);
  assert.equal(archive.completed, scouted.watch.completed);
  assert.equal(archive.summary, undefined);
  assert.deepEqual(planWatchRound(signed), []);
});

test("A verified NCAA prospect who goes undrafted can sign after age-out and retain only observed history", () => {
  const evidence = draftEvidence.find((item) => item.name === "Sammy Nelson");
  const row = D1.find((item) => item.key === evidence.key);
  const scouted = review(fresh(), row);
  const l = openCohorts(scouted.l);
  const original = Object.values(l.players).find(
    (p) => p.worldOrigin?.id === "person/" + evidence.key,
  );
  assert.equal(original.status, "pool");
  assert.deepEqual(l.worldWatch, [scouted.watch]);
  assert.deepEqual(scouted.watch.collegeModel, { id: "person/" + evidence.key, role: "regular" });
  assert.equal(scouted.watch.summary, "Projected NHL OVR " + collegeGrade(scouted.l, row).range);
  l.phase = "Free agency";
  l.date = "2027-07-01";
  afterDraft(l);
  assert.equal(original.status, "pool");
  l.season = 2027;
  l.date = "2028-07-01";
  afterDraft(l);
  assert.equal(original.status, "free");
  assert.equal(original.drafted, null);
  assert.equal(original.contract, null);
  assert.equal(original.firstDeal, undefined);
  assert.equal(collegeHistory(l, original), undefined);

  const accepted = offerContract(l, original.id, {
    years: 3,
    salary: 1025000,
    twoWay: true,
    minorSalary: 87500,
  });
  assert.equal(accepted.reply.answer, "accept");
  const signed = reload(accepted.league);
  const player = signed.players[original.id];
  assert.equal(player.drafted, null);
  assert.equal(player.contract.entry, true);
  assert.equal(player.firstDeal.season, 2028);
  const archived = collegeHistory(signed, player);
  assert.equal(archived.collegePlayer, player.id);
  assert.equal(archived.id, scouted.watch.id);
  assert.equal(archived.completed, scouted.watch.completed);
  assert.equal(archived.summary, scouted.watch.summary);
  const later = { ...signed, season: 2030, date: "2030-11-01" };
  assert.deepEqual(collegeHistory(later, player), archived);
});
