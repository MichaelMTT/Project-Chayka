const test = require("node:test");
const assert = require("node:assert/strict");

async function setup() {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const l = createLeague({ ...defaultConfig(), seed: 100 });
  const input = setupFor(l, l.schedule[0]);
  input.seed = 7001;
  for (const team of input.teams) team.adapts = false;
  return input;
}

test("#218 short-handed away pull separates the goalie and later departures from active skaters", async () => {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { LiveMatch: Prior } =
    await import("../../src/renderer/sim/engine/frozen/live-0.24.0/live.mts");
  const { leaving } = await import("../../src/renderer/sim/match/pose.mts");
  const input = await setup();
  const roster = new Map(
    input.teams.flatMap((t, i) => t.players.map((p) => [p.id, { i, g: p.position === "G" }])),
  );
  const exits = (f) =>
    leaving(
      f,
      (id) => roster.get(id).i,
      (id) => roster.get(id).g,
    );
  // Keep the original 0.25 tactical path, but exercise today's frame writer
  // on each historical state. Later coverage decisions change the game.
  const { LiveMatch: Recorded } =
    await import("../../src/renderer/sim/engine/frozen/live-0.25.0/live.mts");
  const games = [Prior, Recorded].map((Engine) => {
    const game = new Engine(structuredClone(input), true);
    game.setTactics(0, { ...input.teams[0].tactics, entry: "Dump and chase" });
    game.run(40418, () => {});
    game.take();
    if (Engine === Recorded) game.snap = LiveMatch.prototype.snap;
    return game;
  });
  const [prior, live] = games;
  const misses = new Map();
  for (let tick = 40419; tick <= 40744; tick++) {
    for (const game of games) game.run(tick, () => {});
    const old = prior.frames.at(-1),
      frame = live.frames.at(-1);
    const { activeCount, ...motion } = frame;
    assert.deepEqual(motion, old);
    const playing = live.teams.flatMap((t) =>
      t.ice.map((p) => p.id).concat(t.pulled ? [] : [t.goalie.id]),
    );
    assert.equal(activeCount, playing.length);
    assert.deepEqual(frame.onIce.slice(0, activeCount), playing);
    const out = new Set(frame.onIce.filter((id) => !playing.includes(id)));
    assert.deepEqual(exits(frame), out);
    assert.equal(frame.motion.length, frame.onIce.length * 4);
    if (frame.carrier) assert.ok(playing.includes(frame.carrier));
    const guessed = exits(old);
    for (const id of out)
      if (!guessed.has(id)) {
        const away = live.teams[1];
        assert.ok(away.pulled && away.box.short === 1);
        assert.equal(away.ice.length, 5);
        misses.set(id, (misses.get(id) ?? 0) + 1);
      }
  }
  assert.deepEqual(
    [...misses],
    [
      ["p894", 45],
      ["p876", 39],
    ],
  );
});
