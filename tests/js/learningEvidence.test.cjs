const test = require("node:test"),
  assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const x = Object.assign(
  {},
  ...["create", "core", "cohorts", "scoutViews", "storage", "plans", "learningEvidence"].map(
    (name) => require(f + name + ".mts"),
  ),
);
const fixture = () =>
  x.openCohorts(
    x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 283 }),
  );
test("learning pace requires recent saved club observations and does not expose hidden growth", () => {
  const l = fixture(),
    p = Object.values(l.players).find((p) => p.status === "pool");
  const read = (l) => x.learningEvidence(l, p.id);
  l.scouting.knowledge[p.id] = 100;
  assert.equal(read(l).pace, null);
  x.watch(l, p, "pro:a", 80, 100);
  assert.equal(read(l).pace, null);
  x.watch(l, p, "scout", 80, 60);
  assert.equal(read(l).pace, null);
  x.watch(l, p, "scout", 80, 92);
  const snapshot = JSON.stringify(l),
    view = read(l);
  assert.equal(view.pace.observedOn, l.date);
  assert.equal(JSON.stringify(l), snapshot);
  assert.deepEqual(read(x.checkLeague(JSON.parse(snapshot))), view);
  p.potential = 99;
  p.ratings.shooting = 30;
  assert.deepEqual(read(l), view);
  l.date = x.addDays(l.date, 181);
  assert.equal(read(l).pace, null);
  x.watch(l, p, "second", 80, 1);
  assert.equal(read(l).pace, null);
  x.watch(l, p, "second", 80, 92);
  assert.equal(read(l).pace.observedOn, l.date);
  l.date = x.addDays(l.date, -182);
  assert.equal(read(l).pace, null);
  p.estimatedBirth = true;
  assert.equal(read(l).age, null);
});
test("own mentoring and position practice show only the active club's plan", () => {
  const base = fixture(),
    [p, mentor] = x.roster(base, base.user).filter((p) => p.position === "LW");
  p.birth = "2006-03-01";
  mentor.birth = "1991-01-01";
  delete p.alternate;
  const l = x.savePlan(base, p.id, { where: "club", target: 18 }, undefined, {
    learning: "RW",
    mentor: mentor.id,
  });
  const read = () => x.learningEvidence(l, p.id);
  assert.deepEqual(read().mentoring, { active: true, mentorId: mentor.id });
  assert.deepEqual(read().positionPractice, { slot: "RW", games: 0 });
  assert.equal(read().pace, null);
  assert.deepEqual(x.learningEvidence(x.checkLeague(JSON.parse(JSON.stringify(l))), p.id), read());
  l.players[mentor.id].status = "minors";
  assert.deepEqual(read().mentoring, { active: false, mentorId: null });
  l.user = l.clubs.find((c) => c.id !== base.user).id;
  assert.equal(read().mentoring, null);
  assert.equal(read().positionPractice, null);
});
