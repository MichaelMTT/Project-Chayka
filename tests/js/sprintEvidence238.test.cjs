const test = require("node:test"),
  assert = require("node:assert/strict");
const { sprintEvidence } = require("../../scripts/sprintEvidence238.mts");
const { catalogue } = require("../../scripts/skillCatalogue.mjs");
const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
const { roster } = require("../../src/renderer/sim/franchise/core.mts");
function fixture() {
  const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 283 });
  const team = roster(l, l.user),
    [p, m] = team.filter((x) => x.position === "LW"),
    [g, v] = team.filter((x) => x.position === "G");
  const club = l.clubs.find((c) => c.id === l.user);
  club.leaders = { captain: m.id, alternates: [] };
  p.plan = { clubId: l.user, mentor: m.id };
  g.plan = { clubId: l.user, mentor: v.id };
  return { l, p, m, g, v };
}
test("own development review is a single recommendation from current assignments, never a grade", () => {
  const { l, p, m, g, v } = fixture();
  const before = JSON.stringify(l);
  for (const [player, mentor, scope] of [
    [p, m, "skater"],
    [g, v, "goalie"],
  ]) {
    const view = sprintEvidence(l, player.id),
      lead = sprintEvidence(l, mentor.id);
    assert.equal(view.learning.key, scope + ".learning");
    assert.equal(view.learning.evidence.mentoring.mentorId, mentor.id);
    assert.equal(view.learning.evidence.pace, null);
    assert.equal(lead.leadership.key, scope + ".leadership");
    assert.equal(lead.leadership.mentoring, true);
    assert.equal(lead.leadership.letter, scope === "goalie" ? null : "C");
    assert.match(view.review, /assigned mentor/);
    assert.equal(typeof lead.review, "string");
    assert.equal(sprintEvidence({ ...l, user: "elsewhere" }, player.id), null);
  }
  assert.equal(JSON.stringify(l), before);
  m.status = "minors";
  assert.match(sprintEvidence(l, p.id).review, /availability/);
  assert.equal(sprintEvidence(l, m.id).leadership.mentoring, false);
});
test("primary assists and goalie stopping require attributable workload, never skill inputs", () => {
  const { l, p, m, g } = fixture();
  const setup = {
    matchId: "game",
    teams: [
      { clubId: "other", players: [] },
      { clubId: l.user, players: [p, m, g] },
    ],
  };
  const report = {
    matchId: "game",
    final: { players: { [p.id]: { toi: 1200, a: 2 }, [g.id]: { toi: 3600, sa: 30, ga: 3 } } },
    events: [
      { type: "goal", side: "away", assists: [p.id, m.id] },
      { type: "goal", side: "away", assists: [m.id, p.id] },
      { type: "goal", side: "home", assists: [] },
    ],
  };
  const game = { setup, report, date: l.date };
  const read = (q, games = [game]) => sprintEvidence(l, q.id, [], games);
  assert.equal(read(p).benchmark.primary, 1);
  assert.equal(read(p).benchmark.per60, 3);
  assert.equal(read(g).benchmark.shots, 30);
  assert.equal(read(g).benchmark.saveFraction, 0.9);
  assert.deepEqual(read(g).scouting, read(g, []).scouting);
  assert.equal(read(p, [{ ...game, date: "2099-01-01" }]).benchmark.per60, null);
  assert.equal(read(g, []).benchmark.saveFraction, null);
  assert.throws(() => read(g, [game, game]), /Duplicate/);
  report.final.players[g.id].ga = 31;
  assert.throws(() => read(g), /Invalid goalie/);
  report.events.shift();
  assert.throws(() => read(p), /Incomplete/);
});
test("only visible scoped scout ranges contribute to the four sections and role fits", () => {
  const { l, p, g } = fixture();
  for (const q of [p, g]) {
    for (const k of ["ratings", "potential", "growth"])
      Object.defineProperty(q, k, {
        get() {
          throw Error("private");
        },
      });
    const rows = catalogue.entries
      .filter((e) => e.scope === (q === g ? "goalie" : "skater"))
      .map((e) => ({
        kind: "scout-range",
        visible: true,
        version: catalogue.version,
        viewer: l.user,
        player: q.id,
        position: q.position,
        skill: e.id,
        date: l.date,
        low: 60,
        high: 80,
      }));
    const project = (r) => sprintEvidence(l, q.id, r).scouting;
    const view = project(rows);
    assert.deepEqual(Object.keys(view.categories), [
      "Offense",
      "Defense",
      "Physicals",
      "Intangibles",
    ]);
    assert.ok(view.roles.every((r) => r.fit?.low === 60 && r.fit.high === 80));
    for (const diff of [
      { viewer: "other" },
      { player: "other" },
      { visible: false },
      { date: "2099-01-01" },
    ])
      assert.deepEqual(project(rows.map((r) => ({ ...r, ...diff }))), project([]));
  }
});
