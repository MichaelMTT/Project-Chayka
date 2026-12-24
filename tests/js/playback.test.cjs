const test = require("node:test"),
  assert = require("node:assert/strict");
const modules = Promise.all([
  import("../../src/renderer/career/standalone.mts"),
  import("../../src/renderer/career/playback.mts"),
]);
test("every finish has a playable timeline with matching score, shooter and rink limits", async () => {
  const [m, p] = await modules,
    seen = new Set();
  for (let i = 1; i <= 100; i++) {
    const c = m.newCareer("nor", i),
      f = c.fixtures[0],
      game = m.simulate(c, f);
    if (seen.has(game.result.finish)) continue;
    seen.add(game.result.finish);
    const t = p.timeline(c, f, game);
    for (const clip of t.spans) {
      const state = p.sample(t, clip.hit);
      assert.equal(state.shown.home, clip.event.home);
      assert.equal(state.shown.away, clip.event.away);
      if (clip.event.shooter) assert.equal(state.owner.id, clip.event.shooter);
      for (const q of [state.puck, ...state.players])
        assert.ok(q.x >= 0 && q.y >= 0 && q.x <= 100 && q.y <= 100);
      if (clip.shot)
        assert.equal(
          p.sample(t, clip.hit - 0.1).shown.homeShots + p.sample(t, clip.hit - 0.1).shown.awayShots,
          clip.event.homeShots + clip.event.awayShots - (clip.event.period === 5 ? 0 : 1),
        );
    }
    for (const mode of ["Full game", "Chances", "Goals"]) {
      let n = 0,
        steps = 0;
      while (n < t.end && steps++ < 5000) n = p.advance(t, n, 1, mode);
      assert.equal(n, t.end);
      assert.equal(p.sample(t, n).shown.phase, "final");
    }
  }
  assert.equal(seen.size, 3);
});
test("replaying an event has no effect on results or saved standings", async () => {
  const [m, p] = await modules,
    c = m.newCareer("nor", 94),
    f = c.fixtures[0],
    game = m.simulate(c, f),
    t = p.timeline(c, f, game);
  const snapshot = JSON.stringify(c),
    hit = t.spans.find((s) => s.shot).hit;
  const x = p.sample(t, hit);
  p.sample(t, t.end);
  assert.deepEqual(p.sample(t, hit), x);
  assert.equal(JSON.stringify(c), snapshot);
  assert.deepEqual(m.commitResult(c, f, game.result).results[0], m.completeDay(c).results[0]);
});
test("a committed fixture replays its original tactics after changing strategy and reopening", async () => {
  const [m] = await modules;
  const c = m.newCareer("nor", 17),
    f = c.fixtures.find((f) => f.home === "nor" || f.away === "nor");
  const watched = m.simulate(c, f);
  const after = m.readCareer(JSON.stringify(m.setTactic(m.completeDay(c), "Pressure")));
  assert.deepEqual(m.replayMatch(after, f), watched);
});
