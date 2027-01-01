const test = require("node:test"),
  assert = require("node:assert/strict");
const x = Object.assign(
  {},
  ...["core", "create", "scouting", "cohorts", "draftVisits", "storage", "scoutViews"].map((n) =>
    require("../../src/renderer/sim/franchise/" + n + ".mts"),
  ),
);
function make(seed = 2) {
  const l = x.openCohorts(
    x.createLeague({ ...x.defaultConfig(), seed, clubs: 8, games: 28, playoffClubs: 4 }),
  );
  const clubs = l.clubs.map((c) => c.id).filter((id) => id !== l.user);
  return { l, clubs, pool: x.prospects(l) };
}
const reload = (l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
function observe(l, pool, days) {
  for (let i = 0; i < days; i++) {
    x.observeDraft(l, pool);
    l.date = x.addDays(l.date, 1);
  }
}
test("Draft departments spend only staffed visits, independently of the user and game RNG", () => {
  const {
    l,
    clubs: [a, b, c],
    pool,
  } = make();
  const rng = l.rng,
    own = JSON.stringify(l.scouting);
  l.staff = l.staff.filter((s) => s.clubId !== c || s.role !== "Scout");
  x.observeDraft(l, pool);
  const book = l.draftVisits.clubs;
  assert.equal(book[l.user], undefined);
  assert.equal(Object.keys(book[a].players).length, 12);
  assert.notDeepEqual(Object.keys(book[a].players), Object.keys(book[b].players));
  assert.deepEqual(book[c].players, {});
  assert.equal(JSON.stringify(l.scouting), own);
  assert.equal(l.rng, rng);
  const saved = reload(l);
  x.observeDraft(saved, pool);
  assert.deepEqual(saved.draftVisits, l.draftVisits);
});
test("CPU draft choices consume actual observations and cannot reroll after reload or hidden edits", () => {
  const {
    l,
    clubs: [club],
    pool,
  } = make();
  observe(l, pool, 91);
  const reports = l.draftVisits.clubs[club].players;
  assert.equal(Object.keys(reports).length, pool.length);
  assert.ok(Object.values(reports).every((v) => v[5] >= 2 && v[5] <= 3));
  l.draft = { order: [club, l.user], made: [] };
  const first = (a) => x.nextPick(a).draft.made[0].playerId;
  const id = first(l),
    saved = reload(l);
  assert.equal(first(saved), id);
  for (const p of x.prospects(saved)) {
    p.potential = p.id === id ? 30 : 99;
    for (const key of Object.keys(p.ratings)) p.ratings[key] = p.id === id ? 30 : 99;
    x.watch(saved, p, "private", 99, 100);
  }
  assert.equal(first(saved), id);
  assert.deepEqual(reports, saved.draftVisits.clubs[club].players);
});
test("Scout quality narrows typical errors without making strong staff perfect or weak staff useless", () => {
  let strong = 0,
    weak = 0,
    n = 0,
    miss = 0,
    hit = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const {
      l,
      clubs: [club],
      pool,
    } = make();
    const measure = (rating) => {
      const a = structuredClone(l);
      for (const s of a.staff) if (s.clubId === club && s.role === "Scout") s.rating = rating;
      observe(a, pool, 60);
      return a.draftVisits.clubs[club].players;
    };
    const low = measure(45),
      high = measure(90);
    for (const p of pool) {
      const w = Math.abs(low[p.id][3] - p.potential),
        s = Math.abs(high[p.id][3] - p.potential);
      strong += s;
      weak += w;
      hit += Number(w <= 1);
      miss += Number(s >= 5);
      n++;
    }
  }
  assert.ok(strong < weak && hit > 0 && miss > 0);
  console.log({ n, strong: strong / n, weak: weak / n, hit, miss });
});

test("A missing book upgrades on the first scouting day and a corrupt report is rejected", () => {
  const {
    l,
    clubs: [club],
  } = make();
  const old = reload(l);
  assert.equal(old.draftVisits, undefined);
  x.scoutDay(old);
  const [entry] = Object.values(old.draftVisits.clubs[club].players);
  entry[0] = "2099-01-01";
  assert.throws(() => reload(old), /club draft report/);
});
test("Manual priorities and saved copies cannot buy extra CPU visits", () => {
  const { l } = make();
  const copy = reload(l);
  for (const s of copy.staff.filter((s) => s.clubId === copy.user && s.role === "Scout"))
    copy.scouting.assigned[s.id] = "CAN";
  for (let day = 0; day < 10; day++) {
    for (const a of [l, copy]) {
      x.scoutDay(a);
      a.date = x.addDays(a.date, 1);
    }
  }
  assert.deepEqual(reload(copy).draftVisits, l.draftVisits);
});

test("A missing club in an active draft book has the same neutral view as an empty department", () => {
  const {
    l,
    clubs: [club],
    pool,
  } = make();
  x.observeDraft(l, pool);
  l.draft = { order: [club, l.user], made: [] };
  const first = (a) => x.nextPick(a).draft.made[0].playerId;
  l.draftVisits.clubs[club].players = {};
  const neutral = first(l);
  delete l.draftVisits.clubs[club];
  const old = reload(l);
  for (const p of x.prospects(old)) {
    p.potential = p.id === neutral ? 30 : 99;
    for (const key of Object.keys(p.ratings)) p.ratings[key] = p.id === neutral ? 30 : 99;
  }
  assert.equal(first(old), neutral);
});
