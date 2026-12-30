const test = require("node:test");
const assert = require("node:assert/strict");
async function setup() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "lines", "medical", "injuries", "storage", "affiliate", "restPreview"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), seed: 1, clubs: 8, playoffClubs: 4, games: 28 });
  return { x, l };
}
function hurt(x, l, id, description = "Bruised ribs", days = 4) {
  l.players[id].injury = { description, days, until: x.addDays(l.date, days) };
}
test("#152 rest preview matches the actual repaired sheet without dressing a cleared skater", async () => {
  const { x, l } = await setup();
  const c = x.clubOf(l, l.user);
  c.lines = x.sheetFor(l, c).lines;
  const id = c.lines.forwards[0][1];
  hurt(x, l, id);
  const before = JSON.stringify(l);
  const r = x.restPreview(l, id);
  assert.ok(r.report.cleared);
  assert.deepEqual(r.problems, []);
  assert.ok(r.conversation.wish && r.conversation.advice);
  assert.ok(r.cover.some((s) => s.unit === "forwards"));
  const sheet = x.sheetFor(l, c);
  assert.ok(!sheet.players.some((p) => p.id === id));
  for (const s of r.cover) {
    const row = s.unit === "extra" ? sheet.lines.extra : sheet.lines[s.unit][s.row];
    assert.equal(row[s.slot], s.playerId);
    assert.ok(x.available(l, l.players[s.playerId]));
  }
  assert.equal(JSON.stringify(l), before);
  assert.deepEqual(x.restPreview(x.checkLeague(JSON.parse(before)), id), r);
  assert.equal(x.restPreview(l, "missing"), null);
});
test("#152 locks survive exclusions, setbacks and recovery with no stale preview", async () => {
  const { x, l } = await setup();
  const c = x.clubOf(l, l.user);
  const id = x.sheetFor(l, c).lines.forwards[0][1];
  const n = x.setLineLock(x.setLines(l, null), { unit: "forwards", row: 0, slot: 1 }, id);
  const club = x.clubOf(n, n.user);
  for (const reason of ["Concussion", "Torn ligament"]) {
    hurt(x, n, id, reason);
    const r = x.restPreview(n, id);
    assert.equal(r.report.cleared, false);
    assert.equal(r.cover[0].playerId, x.sheetFor(n, club).lines.forwards[0][1]);
    assert.notEqual(r.cover[0].playerId, id);
  }
  const p = n.players[id];
  delete p.injury.days;
  assert.ok(!x.restPreview(n, id).report.cleared);
  hurt(x, n, id, "Shoulder", 12);
  p.injury.slipped = true;
  assert.deepEqual(x.restPreview(n, id).report, x.medical(n, p));
  assert.ok(!JSON.stringify(x.restPreview(n, id)).includes("clearedFrom"));
  n.date = p.injury.until;
  assert.equal(x.restPreview(n, id), null);
  assert.equal(x.sheetFor(n, club).lines.forwards[0][1], id);
  hurt(x, n, id, "Concussion");
  assert.equal(x.restPreview(n, id).report.cleared, false);
});
test("#152 no substitute when the goalie pair is short, no access to other clubs or benches", async () => {
  const { x, l } = await setup();
  const other = l.clubs.find((c) => c.id !== l.user);
  const foreign = x.roster(l, other.id)[0].id;
  hurt(x, l, foreign);
  assert.equal(x.restPreview(l, foreign), null);
  const goalies = x.roster(l, l.user).filter((p) => p.position === "G");
  for (const p of goalies.slice(1)) hurt(x, l, p.id);
  const r = x.restPreview(l, goalies[1].id);
  assert.ok(r.problems.length);
  assert.deepEqual(r.cover, []);
  assert.deepEqual(r.goalies, []);
  const farm = x.roster(l, l.user, "minors")[0].id;
  hurt(x, l, farm);
  assert.equal(x.restPreview(l, farm), null);
  const view = x.viewOf(l);
  assert.deepEqual(x.restPreview(view, farm).problems, []);
  assert.equal(x.restPreview(view, goalies[1].id), null);
});

test("#152 the same real setback occurs with or without a preview and recovery clears it", async () => {
  const { x, l } = await setup();
  const { advance } = await import("../../src/renderer/sim/franchise/season.mts");
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const injury = { description: "Shoulder", days: 20, until: x.addDays(l.date, 3) };
  const tomorrow = { ...l, date: x.addDays(l.date, 1) };
  const p = x
    .roster(l, l.user)
    .find((q) => q.position !== "G" && x.setback(tomorrow, { ...q, injury }));
  assert.ok(p);
  p.injury = injury;
  const noPreview = structuredClone(l);
  const first = x.restPreview(l, p.id);
  assert.ok(first);
  const actual = (await advance(l, quickEngine, "day")).league;
  const baseline = (await advance(noPreview, quickEngine, "day")).league;
  assert.ok(actual.players[p.id].injury.slipped);
  assert.deepEqual(actual.players[p.id].injury, baseline.players[p.id].injury);
  assert.equal(actual.rng, baseline.rng);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(actual)));
  assert.deepEqual(x.restPreview(saved, p.id).report, x.medical(saved, saved.players[p.id]));
  assert.equal(x.setback(saved, saved.players[p.id]), 0);
  saved.date = x.addDays(saved.players[p.id].injury.until, -1);
  const recovered = (await advance(saved, quickEngine, "day")).league;
  assert.equal(recovered.players[p.id].injury, null);
  assert.equal(x.restPreview(recovered, p.id), null);
});
