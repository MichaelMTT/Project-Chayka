const test = require("node:test");
const assert = require("node:assert/strict");

const franchise = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "lines", "mentors", "plans", "season", "storage", "upgrade"].map(
        (name) => import(franchise + name + ".mts"),
      ),
    )),
    await import("../../scripts/quick.mjs"),
  );

const terms = { where: "club", target: 16 };
function pairing(x) {
  const original = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 218,
  });
  const club = x.clubOf(original, original.user);
  const [id, mentorId] = club.lines.forwards[0];
  const replacementId = club.lines.forwards[1][0];
  for (const [playerId, age] of [
    [id, 19],
    [mentorId, 34],
    [replacementId, 33],
  ]) {
    const player = original.players[playerId];
    player.birth = original.season - age + "-01-01";
    if (playerId !== id) {
      for (const skill of Object.keys(player.ratings)) player.ratings[skill] = 90;
      player.ratings.shooting = 96;
    }
  }
  const l = x.savePlan(original, id, terms, "Shooting", { mentor: mentorId });
  return { l, p: l.players[id], mentor: l.players[mentorId], replacementId };
}

async function nextGame(x, l) {
  const game = l.schedule.find((g) => !g.result && (g.home === l.user || g.away === l.user));
  l.date = game.date;
  const setup = x.setupFor(l, game);
  const report = await x.quickEngine.result(setup);
  return { game, setup, report };
}

test("calendar games give a pair capped practice with no duplicate, scratch, injury or affiliate credit", async () => {
  const x = await load();
  const { l, p, mentor } = pairing(x);
  const { game, setup, report } = await nextGame(x, l);
  assert.ok(report.final.players[p.id]?.toi > 0 && report.final.players[mentor.id]?.toi > 0);
  x.recordGame(l, game, report, setup);
  const first = { date: game.date, games: 1 };
  assert.deepEqual(p.plan.mentorPractice, first);
  x.watchPlans(l, "club", game, report, setup);
  assert.deepEqual(p.plan.mentorPractice, first);

  const scratch = await nextGame(x, l);
  assert.ok(scratch.report.final.players[mentor.id]?.toi > 0);
  scratch.report.final.players[mentor.id].toi = 0;
  x.recordGame(l, scratch.game, scratch.report, scratch.setup);
  assert.deepEqual(p.plan.mentorPractice, first);

  const placed = await nextGame(x, l);
  p.status = "minors";
  x.watchPlans(l, "minors", placed.game, placed.report);
  assert.deepEqual(p.plan.mentorPractice, first);
  p.status = "club";

  placed.report.injuries = [{ player: mentor.id, days: 1, description: "Upper body" }];
  x.recordGame(l, placed.game, placed.report, placed.setup);
  assert.deepEqual(p.plan.mentorPractice, first);
  for (let i = 0; i < x.mentorGames + 1; i++) {
    const n = await nextGame(x, l);
    assert.ok(n.report.final.players[p.id]?.toi > 0 && n.report.final.players[mentor.id]?.toi > 0);
    x.recordGame(l, n.game, n.report, n.setup);
  }
  assert.deepEqual(p.plan.mentorPractice, { date: l.date, games: x.mentorGames });
});

test("the same assignment keeps practice across saved plan edits and camp; reassignment clears it", async () => {
  const x = await load();
  let { l, p, mentor, replacementId } = pairing(x);
  assert.equal(p.plan.mentorPractice, undefined);
  assert.equal(x.mentorLean(l, p, mentor, true), 1.4);
  x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l))));
  const { game, setup, report } = await nextGame(x, l);
  x.recordGame(l, game, report, setup);
  const first = p.plan.mentorPractice;
  l = x.savePlan(l, p.id, { where: "club", target: 18 });
  l = x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l))));
  p = l.players[p.id];
  assert.deepEqual(p.plan.mentorPractice, first);
  x.tidyPlans(l, true);
  assert.deepEqual(p.plan.mentorPractice, first);
  const busted = structuredClone(l);
  busted.players[p.id].plan.mentorPractice.games = x.mentorGames + 1;
  assert.throws(() => x.checkLeague(busted), /plan/i);
  const reassigned = x.savePlan(l, p.id, terms, undefined, { mentor: replacementId });
  assert.equal(reassigned.players[p.id].plan.mentorPractice, undefined);
  const returned = x.savePlan(reassigned, p.id, terms, undefined, { mentor: mentor.id });
  assert.equal(returned.players[p.id].plan.mentorPractice, undefined);
  const rival = l.clubs.find((c) => c.id !== l.user);
  l.players[mentor.id].clubId = rival.id;
  x.tidyPlans(l);
  assert.equal(p.plan.mentor, undefined);
  assert.equal(p.plan.mentorPractice, undefined);
});

test("practice changes only normalized skill emphasis and fades when the pair has a long break", async () => {
  const x = await load();
  const { l, p, mentor } = pairing(x);
  // Hold learner and mentor ratings constant while comparing compatible roles and paid practice.
  p.position = mentor.position = "LW";
  l.stats[mentor.id] = { ...l.stats[mentor.id], gp: 250 };
  p.plan.mentorPractice = { date: l.date, games: x.mentorGames };
  const strong = x.mentorLean(l, p, mentor, true);
  assert.ok(strong > 1.4 && strong <= 1.6);
  assert.ok(x.mentorLean(l, p, mentor, false) < strong);
  assert.ok(x.mentorLean(l, p, { ...mentor, position: "C" }, true) < strong);
  assert.equal(x.mentorLean(l, p, { ...mentor, position: "RD" }, true), 1);
  assert.equal(x.mentorLean(l, { ...p, position: "G" }, { ...mentor, position: "G" }, true), 1);
  const older = { ...p, birth: l.season - 24 + "-01-01" };
  assert.ok(x.mentorLean(l, older, mentor, true) < strong);
  const lessExperienced = { ...l, stats: { ...l.stats, [mentor.id]: { gp: 0 } } };
  assert.ok(x.mentorLean(lessExperienced, p, { ...mentor, career: [] }, true) < strong);

  const skill = x.mentorSkill(p, mentor);
  const standard = x.shares(p, x.forwardKind(p), 19, skill);
  const sustained = x.shares(p, x.forwardKind(p), 19, skill, strong);
  const { weights } = await import("../../src/renderer/engine/curve.mts");
  const weighted = (shares) =>
    Object.entries(shares).reduce((sum, [k, v]) => sum + v * (weights.W[k] ?? 0), 0);
  assert.ok(Math.abs(weighted(standard) - 1) < 1e-12 && Math.abs(weighted(sustained) - 1) < 1e-12);
  assert.ok(sustained[skill] > standard[skill]);

  const baseline = structuredClone(l);
  delete baseline.players[p.id].plan.mentorPractice;
  x.develop(baseline, 6);
  x.develop(l, 6);
  assert.equal(l.rng, baseline.rng);
  assert.equal(p.potential, baseline.players[p.id].potential);
  assert.ok(p.ratings[skill] >= baseline.players[p.id].ratings[skill]);
  l.date = x.addDays(l.date, 180);
  assert.equal(x.mentorLean(l, p, mentor, true), 1.4);
});

test("coaching advice respects role, availability and staff without replacing an assignment", async () => {
  const x = await load(),
    { l, p } = pairing(x);
  const before = JSON.stringify(l);
  const r = x.recommendedMentor(l, p);
  assert.ok(r);
  assert.notEqual(x.group(r.player.position), "D");
  assert.equal(JSON.stringify(l), before);
  assert.equal(x.recommendedMentor({ ...l, staff: [] }, p), undefined);
  assert.equal(x.recommendedMentor(l, { ...p, estimatedBirth: true }), undefined);
  r.player.estimatedBirth = true;
  assert.notEqual(x.recommendedMentor(l, p)?.player.id, r.player.id);
});
