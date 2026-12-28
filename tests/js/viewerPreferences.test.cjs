const test = require("node:test");
const assert = require("node:assert/strict");
const prefs = import("../../src/renderer/sim/match/preferences.mts");

test("viewer preferences survive separate updates, damaged settings and unavailable storage", async () => {
  const { playbackOptions, rememberPlayback } = await prefs;
  const values = new Map([["blue-line-match-view", '{"camera":"Broadcast"}']]);
  const store = { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) };
  assert.deepEqual(playbackOptions(store), {});
  rememberPlayback({ speed: 1.75, mode: "Key" }, store);
  rememberPlayback({ autoReplay: false, whistles: true }, store);
  assert.deepEqual(playbackOptions(store), {
    speed: 1.75,
    mode: "Key",
    autoReplay: false,
    whistles: true,
  });
  assert.equal(values.get("blue-line-match-view"), '{"camera":"Broadcast"}');
  assert.deepEqual(
    playbackOptions({
      getItem: () => '{"speed":120,"mode":"typo","autoReplay":"false","whistles":true}',
    }),
    { whistles: true },
  );
  assert.deepEqual(playbackOptions({ getItem: () => "broken" }), {});
  const blocked = {
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  };
  rememberPlayback({ speed: 2 }, blocked);
  assert.deepEqual(playbackOptions(blocked), {});
});

test("keyboard steps cover the viewer speeds and keep a paused game still", async () => {
  const { speeds, stepSpeed } = await import("../../src/renderer/sim/match/playback.mts");
  const { MatchController } = await import("../../src/renderer/sim/match/controller.mts");
  const { liveEngine } = await import("../../src/renderer/sim/engine/liveEngine.mts");
  const { labGame } = await import("../../scripts/simlab.mjs");
  const setup = labGame("league", 45);
  assert.deepEqual(speeds, [0.5, 1, 1.25, 1.5, 1.75, 2, 4, 8, 16]);
  const c = await MatchController.open(liveEngine, setup, {
    whistles: true,
    autoReplay: false,
    speed: 0.5,
  });
  assert.equal(c.whistles, true);
  assert.equal(c.autoReplay, false);
  for (const by of [1, -1]) {
    for (const speed of by === 1 ? speeds : [...speeds].reverse()) {
      assert.equal(c.speed, speed);
      c.setSpeed(stepSpeed(c.speed, by));
      c.tick(0.1);
      assert.equal(c.time, 0);
      assert.equal(c.playing, false);
    }
  }
  assert.equal(c.speed, 0.5);
  c.setSpeed(120);
  assert.equal(c.speed, 120);
  c.close();
  const replay = await MatchController.open(liveEngine, setup, { log: [], whistles: true });
  assert.equal(replay.whistles, false);
  replay.close();
});
