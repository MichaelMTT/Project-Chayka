// Retired players keep totals instead of every season line (career format 4).
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "lines",
        "records",
        "scouting",
        "season",
        "storage",
        "totals",
        "upgrade",
      ].map((n) => import(f + n + ".mts")),
    )),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const line = (x, season, playoffs, clubId, more) => ({
  ...x.blank(season, playoffs, clubId),
  ...more,
});
/** A career of three seasons, one playoff run and one season with the affiliate */
function veteran(x, l) {
  const p = Object.values(l.players).find((q) => q.status === "club" && q.position === "C");
  const [a, b] = l.clubs.map((c) => c.id);
  p.career = [
    line(x, 2020, false, a, { gp: 20, g: 5, a: 7, toi: 1000.5, xg: 4.25 }),
    line(x, 2020, true, a, { gp: 4, g: 1, a: 0, toi: 200, xg: 0.5 }),
    line(x, 2021, false, b, { gp: 28, g: 9, a: 11, toi: 1500, xg: 8.5 }),
    line(x, 2023, false, a, { gp: 10, g: 0, a: 2, toi: 300, xg: 0.25 }),
  ];
  p.minors = [line(x, 2019, false, a, { gp: 30, g: 12, a: 9, toi: 1800, xg: 10 })];
  return { p, a, b };
}
const retired = (p) => Object.assign(p, { status: "retired", clubId: null, contract: null });

test("a retired player's season lines become exact totals", async () => {
  const x = await load(),
    { p, a, b } = veteran(x, small(x));
  const active = structuredClone(p);
  x.keepTotals(p);
  assert.deepEqual(p, active, "a player who still plays keeps every season");
  retired(p);
  x.keepTotals(p);
  assert.deepEqual(p.career, []);
  assert.ok(!("minors" in p));
  const { regular, playoffs, affiliate } = p.totals;
  assert.deepEqual(
    [regular.seasons, regular.first, regular.last, regular.clubs],
    [3, 2020, 2023, [a, b]],
  );
  assert.deepEqual(
    [regular.gp, regular.g, regular.a, regular.toi, regular.xg],
    [58, 14, 20, 2800.5, 13],
  );
  assert.deepEqual([playoffs.gp, playoffs.g, playoffs.seasons], [4, 1, 1]);
  assert.deepEqual([affiliate.gp, affiliate.g, affiliate.seasons], [30, 12, 1]);
  for (const k of ["season", "playoffs", "clubId"]) assert.ok(!(k in regular));
  const once = structuredClone(p);
  x.keepTotals(p);
  assert.deepEqual(p, once, "doing it again changes nothing");
});

test("a season filed after the totals were made is added to them", async () => {
  const x = await load(),
    { p, b } = veteran(x, small(x));
  x.keepTotals(retired(p));
  p.career.push(line(x, 2024, false, b, { gp: 2, g: 1, a: 1, toi: 60, xg: 1 }));
  x.keepTotals(p);
  assert.deepEqual(
    [p.totals.regular.seasons, p.totals.regular.last, p.totals.regular.gp, p.totals.regular.g],
    [4, 2024, 60, 15],
  );
});

test("a number that one season does not know is unknown in the total", async () => {
  const x = await load(),
    { p } = veteran(x, small(x));
  p.career[0].xg = null;
  delete p.career[2].hdsa;
  x.keepTotals(retired(p));
  assert.equal(p.totals.regular.xg, null);
  assert.equal(p.totals.regular.hdsa, null);
  assert.equal(p.totals.regular.g, 14);
});

for (const schema of [3, 4])
  test(`a career in format ${schema} opens with the same totals, and the file itself is not touched`, async () => {
    const x = await load(),
      l = small(x),
      { p } = veteran(x, l);
    const other = Object.values(l.players).find((q) => q.status === "club" && q.id !== p.id);
    other.career = structuredClone(p.career);
    retired(p);
    // Format 4 already had the totals.
    if (schema === 4) x.keepTotals(p);
    l.config.nhlRules = false;
    l.schema = schema;
    for (const c of l.clubs) c.lines = null;
    const before = structuredClone(l);
    const next = x.checkLeague(l);
    assert.deepEqual(l, before);
    assert.equal(next.schema, 18);
    assert.equal(next.players[p.id].totals.regular.g, 14);
    assert.deepEqual(next.players[p.id].career, []);
    // Ratings move to the scale of format 5, which has its own tests, and a message says so.
    assert.deepEqual(next.players[other.id].career, before.players[other.id].career);
    const rest = (v) => ({ ...v, players: 0, schema: 0, news: 0, serial: 0 });
    assert.deepEqual(rest(next), rest(before), "nothing else changes");
    const text = JSON.stringify(next);
    assert.equal(JSON.stringify(x.checkLeague(JSON.parse(text))), text, "opening it again too");
  });

test("damaged season lines are refused", async () => {
  const x = await load();
  for (const k of ["career", "minors"]) {
    const l = small(x),
      { p } = veteran(x, l);
    retired(p)[k] = {};
    l.schema = 3;
    assert.throws(() => x.checkLeague(l), /A player record is damaged/, k);
  }
});

test("training camp files the last season first, then keeps only totals", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x);
  // A veteran without a contract stops at the latest in camp.
  const { p } = veteran(x, l);
  l.stats[p.id] = line(x, l.season, false, p.clubId, { gp: 6, g: 3, a: 1, toi: 90, xg: 1 });
  retired(p);
  for (const c of l.clubs) c.lines = null;
  const year = l.season;
  for (let i = 0; i < 100 && l.season === year; i++) {
    l = (await x.advance(l, quickEngine, l.phase === "Free agency" ? "week" : "month")).league;
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    else if (x.blocker(l)) l = x.assistantRoster(l);
  }
  assert.equal(l.season, year + 1);
  const now = l.players[p.id];
  assert.deepEqual([now.career, now.totals.regular.g, now.totals.regular.gp], [[], 17, 64]);
  for (const q of Object.values(l.players))
    if (q.status === "retired") assert.ok(!q.career.length && !q.minors && q.totals, q.id);
  assert.ok(Object.values(l.players).some((q) => q.status !== "retired" && q.career.length));
});

test("an affiliate-only retirement preserves both AHL totals and no NHL games through reload", async () => {
  const x = await load(),
    l = small(x);
  const { retire } = await import(f + "clubs.mts");
  const p = Object.values(l.players).find((q) => q.status === "free" && !q.career.length);
  p.minors = [
    line(x, 2025, false, l.user, { gp: 24, g: 4 }),
    line(x, 2025, true, l.user, { gp: 3, g: 1 }),
  ];
  retire(l, p);
  assert.equal(l.players[p.id]?.status, "retired");
  x.keepTotals(p);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l))).players[p.id];
  x.keepTotals(saved);
  assert.equal(saved.totals.affiliate.gp, 24);
  assert.equal(saved.totals.affiliatePlayoffs.gp, 3);
  assert.equal(saved.totals.regular, undefined);
  assert.equal(saved.totals.playoffs, undefined);
  assert.equal(saved.minors, undefined);
});
