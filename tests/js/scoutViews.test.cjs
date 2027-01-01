const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "scoutViews", "scouting", "season", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    await import("../../src/renderer/sim/engine/preview.mts"),
    await import("../../src/renderer/engine/curve.mts"),
  );

const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 26 });
const roundTrip = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
const digest = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const widths = (r) => [r.now[1] - r.now[0], r.ceiling[1] - r.ceiling[0]];
const viewFor = (x, l, p, rating = 90, coverage = 100, scout = "scout") => {
  x.watch(l, p, scout, rating, coverage);
  l.scouting.knowledge[p.id] = coverage;
  return x.report(l, p);
};
const enterCamp = async (x, l) => {
  l.history = [{ year: l.season, awards: [], standings: l.clubs.map((c) => ({ clubId: c.id })) }];
  l.date = x.addDays(x.seasonDates(l.season).camp, -1);
  return (await x.advance(l, x.previewEngine, "day")).league;
};

test("hashed scout normals have mean near zero and deviation near one", async () => {
  const x = await load();
  const sample = Array.from({ length: 20_000 }, (_, i) =>
    x.scoutNormal("bl-q-2026", 26, "s8", `p${i}`, "look", i % 4),
  );
  const mean = sample.reduce((sum, n) => sum + n, 0) / sample.length;
  const deviation = Math.sqrt(sample.reduce((sum, n) => sum + (n - mean) ** 2, 0) / sample.length);
  assert.ok(Math.abs(mean) < 0.025, mean);
  assert.ok(Math.abs(deviation - 1) < 0.025, deviation);
});

test("before a visit the public talk is wide, low confidence, useful and sometimes wrong", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 26 });
  const pool = x.prospects(l).map((p) => ({ p, r: x.report(l, p) }));
  for (const { p, r } of pool) {
    assert.deepEqual(widths(r), [14, 32]);
    assert.equal(r.confidence, "Low");
    assert.equal(r.watched, null);
    assert.deepEqual(x.report(l, p), r);
  }
  assert.equal(l.scouting.views, undefined);
  const missed = pool.filter(
    ({ p, r }) => p.potential < r.ceiling[0] || p.potential > r.ceiling[1],
  ).length;
  assert.ok(missed > 0 && missed < pool.length / 3, `${missed} of ${pool.length} missed`);
  // The first board is worth reading: its top is clearly better than the class.
  const mean = (rows) => rows.reduce((n, { p }) => n + p.potential, 0) / rows.length;
  const top = [...pool].sort((a, b) => b.r.rank - a.r.rank).slice(0, 30);
  assert.ok(mean(top) > mean(pool) + 6, `${mean(top)} against ${mean(pool)}`);
});

test("a weak scout can overshoot the whole range and a saved view ignores later ratings", async () => {
  const x = await load(),
    l = league(x);
  const rng = l.rng;
  const pool = x.prospects(l);
  const p = pool.find((p) => viewFor(x, l, p, 40, 100).ceiling[0] > p.potential);
  assert.ok(p, "a 40-rated scout can put the entire range too high even at full coverage");
  const before = x.report(l, p);
  p.potential -= 2;
  for (const k of Object.keys(p.ratings)) p.ratings[k] += 2;
  assert.ok(before.ceiling[0] > p.potential);
  for (let i = 0; i < 3; i++) assert.deepEqual(x.report(l, p), before);
  const saved = roundTrip(x, l);
  assert.deepEqual(x.report(saved, saved.players[p.id]), before);
  assert.equal(l.rng, rng, "opinions use no league random draws");
  assert.deepEqual(x.scoutRange(-10, 8), [30, 46]);
  assert.deepEqual(x.scoutRange(120, 8), [83, 99]);
});

test("daily and weekly calendar advances save the same views", async () => {
  const x = await load(),
    l = league(x);
  const week = (await x.advance(l, x.previewEngine, "week")).league;
  let daily = l;
  for (let i = 0; i < 7; i++) daily = (await x.advance(daily, x.previewEngine, "day")).league;
  assert.equal(week.date, x.addDays(l.date, 7));
  assert.equal(daily.date, week.date);
  assert.ok(Object.keys(week.scouting.views).length > 20);
  assert.deepEqual(week.scouting.views, daily.scouting.views);
  assert.deepEqual(week.scouting.knowledge, daily.scouting.knowledge);
});

test("a departed scout's view widens and loses confidence as it ages", async () => {
  const x = await load(),
    l = league(x);
  const [p] = x.prospects(l);
  const scout = l.staff.find((s) => s.clubId === l.user && s.role === "Scout");
  const fresh = viewFor(x, l, p, 90, 100, scout.id);
  assert.equal(fresh.confidence, "High");
  l.staff = l.staff.filter((s) => s !== scout);
  assert.deepEqual(x.report(roundTrip(x, l), p), fresh);
  l.date = x.addDays(l.date, 180);
  const older = x.report(l, p);
  assert.equal(older.watched, fresh.watched);
  assert.equal(older.confidence, "Moderate");
  assert.ok(widths(older).every((n, i) => n > widths(fresh)[i]));
});

test("disagreement between scouts widens the potential range and reduces confidence", async () => {
  const x = await load(),
    l = league(x);
  const p = x.prospects(l).at(-1);
  const first = viewFor(x, l, p);
  p.potential = 99;
  const mixed = viewFor(x, l, p, 90, 100, "second");
  assert.ok(widths(mixed)[1] > widths(first)[1]);
  assert.equal(first.confidence, "High");
  assert.notEqual(mixed.confidence, "High");
});

test("a second look counts once per period and DONE prospects get a follow-up when due", async () => {
  const x = await load(),
    l = league(x);
  const [p, unfinished] = x.prospects(l);
  const [s, ...rest] = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  l.staff = l.staff.filter((s) => !rest.includes(s));
  l.scouting.list = [p.id, unfinished.id];
  l.scouting.assigned[s.id] = "Shortlist";
  const start = l.date;
  viewFor(x, l, p, 65, 90, s.id);
  l.date = x.addDays(start, 10);
  viewFor(x, l, p, 65, 100, s.id);
  const dateAndLooks = () => {
    const [last, counted, , , , looks] = l.scouting.views[p.id][s.id];
    return [last, counted, looks];
  };
  assert.deepEqual(dateAndLooks(), [l.date, start, 1]);
  l.date = x.addDays(start, 54);
  x.scoutDay(l);
  assert.deepEqual(dateAndLooks(), [x.addDays(start, 10), start, 1]);
  l.date = x.addDays(start, 55);
  x.scoutDay(l);
  assert.deepEqual(dateAndLooks(), [x.addDays(start, 10), start, 1], "unfinished assignment first");
  l.scouting.list = [p.id];
  x.scoutDay(l);
  x.scoutDay(l);
  assert.deepEqual(dateAndLooks(), [l.date, l.date, 2]);
  l.date = x.addDays(start, 80);
  viewFor(x, l, p, 65, 100, s.id);
  assert.deepEqual(dateAndLooks(), [l.date, x.addDays(start, 55), 2]);
  l.date = x.addDays(start, 100);
  viewFor(x, l, p, 65, 100, s.id);
  assert.deepEqual(dateAndLooks(), [l.date, l.date, 3], "counting uses the last counted look");
});

test("a mid-class save reproduces the old report, random draws and draft until camp", async () => {
  const x = await load();
  let l = league(x);
  const [p] = x.prospects(l);
  l.scouting.knowledge[p.id] = 71;
  l.scouting.assigned[l.staff.find((s) => s.role === "Scout" && s.clubId === l.user).id] =
    "Shortlist";
  l.scouting.list = [p.id];
  l = roundTrip(x, l);
  for (let i = 0; i < 20; i++) x.scoutDay(l);
  assert.equal(l.scouting.views, undefined);
  // Captured before J26 from this seed and these assignments.
  assert.equal(l.rng, 3862134141);
  assert.equal(
    digest(l.scouting.knowledge),
    "5d883a3117efca8cdd2372e0881b61f040d74b0ac6a54583c4427fb3ef9a0df4",
  );
  const { known, now, ceiling, learns, rank } = x.report(l, l.players[p.id]);
  assert.deepEqual(
    { known, now, ceiling, learns, rank },
    { known: 100, now: [61, 64], ceiling: [96, 99], learns: "Usual", rank: 170.5 },
  );
  l.scouting.list = [];
  x.openDraft(l);
  l = x.runDraft(l, true);
  assert.equal(l.rng, 3230298471);
  assert.equal(
    digest(l.draft.made),
    "623ba3cedcd955b7a4b894ca171ffc8f4f32bd80c7b471e09fd2b2ade75a30f1",
  );

  const dates = x.seasonDates(l.season);
  l.date = x.addDays(dates.market, -1);
  l.phase = "Draft";
  l = (await x.advance(l, x.previewEngine, "day")).league;
  assert.equal(l.phase, "Free agency");
  assert.ok(x.legacyClass(l));
  l = await enterCamp(x, l);
  assert.equal(l.phase, "Training camp");
  assert.deepEqual(l.scouting.knowledge, {});
  assert.equal(x.legacyClass(l), false);
  x.scoutDay(l);
  assert.ok(Object.keys(l.scouting.views).length > 0);
});

test("a damaged scouting view or draft copy is refused during loading", async () => {
  const x = await load(),
    l = league(x);
  const [p] = x.prospects(l);
  viewFor(x, l, p);
  const brokenViews = [
    { missing: l.scouting.views[p.id] },
    { [p.id]: { scout: [l.date] } },
    { [p.id]: { scout: [l.date, l.date, 50, Infinity, 0, 1, 90, 100] } },
    { [p.id]: { scout: ["2026-11-31", l.date, 50, 75, 0, 1, 90, 100] } },
    { [p.id]: { scout: [l.date, x.addDays(l.date, 1), 50, 75, 0, 1, 90, 100] } },
    null,
  ];
  for (const views of brokenViews) {
    const save = { ...l, scouting: { ...l.scouting, views } };
    assert.throws(() => x.checkLeague(save), /A scouting report is damaged/);
  }
  for (const drafted of [
    { missing: [l.date, 50, 75, "Low"] },
    { [p.id]: [l.date, 50, 75] },
    { [p.id]: [l.date, NaN, 75, "Low"] },
    { [p.id]: ["2026-09-31", 50, 75, "Low"] },
    { [p.id]: [l.date, 75, 50, "High"] },
  ]) {
    const save = { ...l, scouting: { ...l.scouting, drafted } };
    assert.throws(() => x.checkLeague(save), /A draft-day scouting report is damaged/);
  }
});

test("CPU clubs use their scouts' average rating, with a fallback for vacancies", async () => {
  const x = await load();
  for (const ratings of [[40, 90, 95], []]) {
    const l = league(x);
    const club = l.clubs.find((c) => c.id !== l.user).id;
    const scouts = l.staff.filter((s) => s.clubId === club && s.role === "Scout");
    assert.equal(scouts.length, 3);
    if (ratings.length) scouts.forEach((s, i) => (s.rating = ratings[i]));
    else l.staff = l.staff.filter((s) => !scouts.includes(s));
    const own = x.roster(l, club);
    const rank = (p) => {
      const view = x.estimate(l, p, `club:${club}`, ratings.length ? 75 : 60, 85, 1);
      const g = x.group(p.position);
      const thin = own.filter((q) => x.group(q.position) === g).length < (g === "G" ? 2 : 5);
      return (
        x.qualityOf(x.clamp(view.peak, 30, 99)) * 0.62 +
        x.qualityOf(x.clamp(view.now, 30, 99)) * 0.38 +
        (thin ? 1.5 : 0) -
        (g === "G" ? 3 : 0)
      );
    };
    const [expected] = x.prospects(l).sort((a, b) => rank(b) - rank(a));
    l.draft = { order: [club, l.user], made: [] };
    const n = x.runDraft(l);
    assert.equal(n.draft.made[0].playerId, expected.id);
    assert.equal(n.draft.made.length, 1);
    assert.equal(n.scouting.views, undefined);
    assert.equal(n.scouting.drafted, undefined);
  }
});

test("manual and assistant picks keep their draft-day opinions through changes and camp", async () => {
  const x = await load();
  let l = league(x);
  const dates = x.seasonDates(l.season);
  l.date = dates.draft;
  l.phase = "Draft";
  const pool = x.prospects(l);
  const expected = new Map(
    pool.map((p) => {
      const r = viewFor(x, l, p, 90, 85);
      return [p.id, [l.date, ...r.ceiling, r.confidence]];
    }),
  );
  l.draft = {
    order: [l.user, ...l.clubs.map((c) => c.id).filter((id) => id !== l.user)],
    made: [],
  };
  const first = pool[0];
  l = x.draftPlayer(l, first.id);
  const drafted = x.runDraft(l, true);
  assert.deepEqual(x.runDraft(roundTrip(x, l), true).draft.made, drafted.draft.made);
  assert.equal(drafted.rng, l.rng, "CPU opinions use no league random draws");
  l = drafted;
  const own = l.draft.made.filter((m) => m.clubId === l.user);
  assert.ok(own.length > 1);
  assert.equal(Object.keys(l.scouting.drafted).length, own.length);
  for (const { playerId } of own) {
    assert.deepEqual(l.scouting.drafted[playerId], expected.get(playerId));
    l.players[playerId].potential = 99;
  }
  const copies = structuredClone(l.scouting.drafted);
  const observed = structuredClone(l.scouting.views);
  const undrafted = x.prospects(l).map((p) => p.id);
  assert.ok(undrafted.length > 0);
  l.date = x.addDays(dates.market, -1);
  l = (await x.advance(l, x.previewEngine, "day")).league;
  assert.ok(
    undrafted.every((id) => !l.scouting.views[id] && l.scouting.knowledge[id] === undefined),
  );
  l = await enterCamp(x, l);
  const retained = Object.fromEntries(
    Object.entries(observed).filter(
      ([id]) => l.players[id]?.status === "rights" && !l.players[id].contract,
    ),
  );
  assert.ok(Object.keys(retained).length > 0);
  assert.deepEqual(l.scouting.views, retained);
  const saved = roundTrip(x, l);
  assert.deepEqual(saved.scouting.views, retained);
  assert.deepEqual(saved.scouting.drafted, copies);
});

test("prospects rated alike are not listed in the order the class was made, best first", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 26 });
  const pool = x.prospects(l);
  const mean = (ps) => ps.reduce((n, p) => n + p.potential, 0) / ps.length;
  const gap = (ps) => mean(ps.slice(0, 80)) - mean(ps.slice(-80));
  assert.ok(gap(pool) > 8, "ids follow the true ratings");
  const tied = [...pool].sort((a, b) => x.evenly(a.id, b.id));
  assert.ok(Math.abs(gap(tied)) < 4, `${gap(tied)}`);
  assert.deepEqual(
    [...tied].reverse().sort((a, b) => x.evenly(a.id, b.id)),
    tied,
  );
});

test("learning shows as soon as the page says enough is scouted", async () => {
  const x = await load(),
    l = league(x);
  const [p] = x.prospects(l);
  assert.equal(viewFor(x, l, p, 75, x.TELLS - 0.6).learns, null);
  const r = viewFor(x, l, p, 75, x.TELLS - 0.4);
  assert.equal(r.known, x.TELLS);
  assert.notEqual(r.learns, null);
});

test("the ranking tells the best prospects apart where their ranges end at 99", async () => {
  const x = await load(),
    l = league(x);
  const [a, b] = x.prospects(l);
  const today = l.date;
  const see = (p, peak) => {
    (l.scouting.views ??= {})[p.id] = { scout: [today, today, 65, peak, 0, 1, 65, 70] };
    l.scouting.knowledge[p.id] = 70;
    return x.report(l, p);
  };
  const good = see(a, 95),
    best = see(b, 99);
  assert.deepEqual(best.ceiling, good.ceiling);
  assert.equal(best.ceiling[1], 99);
  assert.ok(best.rank > good.rank);
  assert.ok(!("estimate" in best), "the page gets the range, not the number behind it");
  // Away from the ends of the scale the ranking follows the middle of the ranges, as before.
  const plain = see(a, 75);
  const middle =
    (plain.now[0] + plain.now[1]) * 0.35 + (plain.ceiling[0] + plain.ceiling[1]) * 0.65;
  assert.ok(Math.abs(plain.rank - middle) <= 1.1, `${plain.rank} against ${middle}`);
});
