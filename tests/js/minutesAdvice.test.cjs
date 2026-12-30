const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "core", "lines", "iceTime", "minutesAdvice", "plans", "promises", "storage"].map(
        (name) => import("../../src/renderer/sim/franchise/" + name + ".mts"),
      ),
    )),
  );
const make = (x) =>
  x.createLeague({
    ...x.defaultConfig(),
    seed: 1,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    nhlRules: false,
  });
const plan = (x) => x.savePlan(make(x), "p11", { where: "club", target: 14 });
const club = (x, l) => x.clubOf(l, l.user);
const reload = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));

test("#155 requested assistant review is read-only, preserves locked deployments and writes one reversible order", async () => {
  const x = await load(),
    l = x.setLineLock(plan(x), { unit: "forwards", row: 2, slot: 2 }, "p11"),
    c = club(x, l);
  c.instructions.p11 = { powerPlay: "Less" };
  c.recentIce = { p11: [740, 728] };
  const before = structuredClone(l),
    v = x.previewMinutes(l);
  assert.equal(v.playerId, "p11");
  assert.equal(v.planned, 14);
  assert.equal(v.coachId, x.minutesCoach(l).id);
  assert.deepEqual(l, before);
  assert.deepEqual(x.previewMinutes(l), v);
  assert.equal(v.changes.length, 12);
  assert.equal(v.changes[0].id, v.playerId);
  assert.ok(v.changes[0].before < 14 && v.changes[0].after >= 14);
  assert.ok(Math.abs(v.changes.reduce((a, r) => a + r.after - r.before, 0)) < 1e-8);
  const n = x.applyMinutes(l, v),
    changed = club(x, n);
  assert.deepEqual(l, before);
  assert.deepEqual(changed.instructions.p11, { powerPlay: "Less", evenStrength: "More" });
  assert.equal(changed.recentIce, undefined);
  assert.deepEqual({ ...changed, instructions: c.instructions, recentIce: c.recentIce }, c);
  assert.deepEqual(n.players, l.players);
  assert.equal(n.rng, l.rng);
  assert.equal(n.serial, l.serial + 1);
  assert.ok(n.news[0].body.includes(v.coachName));
  assert.equal(n.news[0].playerId, "p11");
  const saved = reload(x, n),
    active = club(x, saved),
    sheet = x.sheetFor(saved, active);
  assert.deepEqual(sheet.lines, c.lines);
  assert.equal(sheet.instructions.p11.evenStrength, "More");
  const rows = x.iceRows(saved, active, sheet.lines);
  for (const d of v.changes) assert.equal(rows.find((r) => r.p.id === d.id).target, d.after);
  assert.equal(x.previewMinutes(saved), null);
  assert.throws(() => x.applyMinutes(saved, v), /review changed/);
  active.instructions.p11.evenStrength = "Team default";
  const manual = reload(x, saved);
  assert.equal(x.previewMinutes(manual), null);
  assert.equal(club(x, manual).instructions.p11.evenStrength, "Team default");
  delete active.instructions.p11.evenStrength;
  assert.throws(() => x.applyMinutes(saved, v), /review changed/);
});

test("#155 forwards and defensemen can meet a minutes promise without changing any promises", async () => {
  const x = await load();
  for (const [id, target] of [
    ["p10", 17],
    ["p17", 21],
  ]) {
    const l = make(x);
    x.makePromise(l, l.players[id], "minutes");
    const v = x.previewMinutes(l);
    assert.equal(v.promised, target);
    const d = v.changes.find((r) => r.id === id);
    assert.ok(d.before < target && d.after >= target);
    const n = reload(x, x.applyMinutes(l, v));
    assert.deepEqual(n.players[id].promise, l.players[id].promise);
    assert.deepEqual(club(x, n).lines, club(x, l).lines);
  }
  const auto = x.setLines(plan(x), null),
    v = x.previewMinutes(auto);
  const n = x.applyMinutes(auto, v);
  assert.equal(club(x, n).lines, null);
  assert.deepEqual(x.sheetFor(n, club(x, n)).lines, x.sheetFor(auto, club(x, auto)).lines);
});

test("#155 no forced recommendation or harm to another player's target", async () => {
  const x = await load();
  assert.equal(x.previewMinutes(make(x)), null);
  for (const target of [10, 13, 16])
    // already met, excessive overshoot, cannot reach
    assert.equal(x.previewMinutes(x.savePlan(make(x), "p11", { where: "club", target })), null);
  const l = plan(x);
  const v = x.previewMinutes(l),
    donor = v.changes.find((r) => r.id === "p3");
  assert.ok(donor.before >= 14 && donor.after < 14);
  const other = x.savePlan(l, "p3", { where: "club", target: 14 });
  assert.equal(x.previewMinutes(other), null);
  assert.throws(() => x.applyMinutes(other, v), /review changed/);
  const promise = plan(x);
  x.makePromise(promise, promise.players.p2, "minutes");
  assert.equal(x.previewMinutes(promise), null);
  for (const id of club(x, l).lines.forwards.flat())
    if (id !== "p11") club(x, l).instructions[id] = { evenStrength: "Less" };
  assert.equal(x.previewMinutes(l), null);
});

test("#155 expired, ineligible, edited or unstaffed previews cannot write an order", async () => {
  const x = await load(),
    l = plan(x),
    v = x.previewMinutes(l);
  for (const edit of [
    (a) => (a.level = "AHL"),
    (a) => (a.phase = "Playoffs"),
    (a) => (a.schedule = []),
    (a) => (a.staff = a.staff.filter((s) => s.id !== v.coachId)),
    (a) => (a.players.p11.injury = { until: x.addDays(a.date, 7) }),
    (a) => (a.players.p11.suspension = { games: 2 }),
    (a) => (club(x, a).instructions.p11 = { evenStrength: "Less" }),
    (a) => (a.players.p11.plan.where = "minors"),
    (a) => a.players.p11.plan.season--,
  ]) {
    const a = structuredClone(l);
    edit(a);
    const before = structuredClone(a);
    assert.equal(x.previewMinutes(a), null);
    assert.throws(() => x.applyMinutes(a, v), /review changed/);
    assert.deepEqual(a, before);
  }
  assert.throws(() => x.applyMinutes(l, { ...v, playerId: "p1" }), /review changed/);
  l.date = x.addDays(l.date, 1);
  assert.throws(() => x.applyMinutes(l, v), /review changed/);
});
