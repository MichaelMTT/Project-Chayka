const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all([
      import("../../src/renderer/sim/match/pose.mts"),
      import("../../src/renderer/sim/match/playback.mts"),
      import("../../src/renderer/engine/live.mts"),
      import("../../scripts/simlab.mjs"),
      import("../../scripts/motionlab.mjs"),
    ])),
  );
const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.02;

test("skaters on the way to the bench are told apart from those who play", async () => {
  const { LiveMatch, labGame, leaving } = await load();
  let going = 0,
    pulled = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
    const s = labGame("league", seed);
    const game = new LiveMatch(s, true);
    const who = new Map(
      s.teams.flatMap((t, i) => t.players.map((p) => [p.id, { i, goalie: p.position === "G" }])),
    );
    while (!game.done) {
      game.run(game.tick + 7, () => {});
      const f = game.take().frames.at(-1);
      if (!f || game.phase === "shootout") continue;
      const real = [...game.leaving.keys()]
        .filter((p) => !game.teams[p.i].ice.includes(p) && game.teams[p.i].goalie !== p)
        .map((p) => p.id);
      // A goalie who left for an extra skater is the club's goalie and still on the way.
      for (const t of game.teams)
        if (t.pulled && game.leaving.has(t.goalie)) {
          real.push(t.goalie.id);
          pulled++;
        }
      const found = leaving(
        f,
        (id) => who.get(id).i,
        (id) => who.get(id).goalie,
      );
      going += real.length;
      // With the away net empty nothing in the list says where the away club ends, so a few of its
      // leaving skaters can pass for the sixth.
      if (game.teams[1].pulled) continue;
      assert.deepEqual([...found].sort(), real.sort(), `seed ${seed} at ${game.time}`);
    }
  }
  assert.ok(going > 500, "changes were seen");
  assert.ok(pulled > 0, "a goalie was pulled");
});

test("a defender backs up facing the rush, and turns for a sprint", async () => {
  const { facing } = await load();
  const puck = { x: 30, y: 0 };
  const role = { goalie: false, has: false, mine: false };
  const at = (vx, r = {}) => facing({ x: 0, y: 0, vx, vy: 0 }, puck, { ...role, ...r });
  assert.ok(near(at(-12), 0), "backwards at an ordinary pace");
  assert.ok(near(at(-24), Math.PI), "turned around at full speed");
  assert.ok(near(at(-12, { has: true }), Math.PI), "a carrier looks where he skates");
  assert.ok(near(at(-12, { mine: true }), Math.PI), "so does a teammate on the way up the ice");
  assert.ok(near(at(0.5), 0), "someone standing watches the puck");
});
test("a goalie stays square to the puck", async () => {
  const { facing } = await load();
  const role = { goalie: true, has: false, mine: false };
  const g = { x: -86, y: 0, vx: 0, vy: 9 };
  assert.ok(near(facing(g, { x: -46, y: 40 }, role), Math.PI / 4));
  // The puck goes behind the net: he does not turn his back to the slot.
  assert.ok(Math.cos(facing(g, { x: -97, y: 6 }, role)) > -0.2);
  const right = { ...g, x: 86 };
  assert.ok(near(facing(right, { x: 46, y: 0 }, role), Math.PI));
});
test("bodies turn the short way", async () => {
  const { turnTo } = await load();
  assert.ok(near(turnTo(3, -3, 1), -3));
  assert.ok(Math.abs(turnTo(0, 3, 0.5) - 0.5) < 1e-9);
});
test("skaters come and go over a few frames, and nobody fades in at the opening draw", async () => {
  const { presence } = await load();
  const frames = Array.from({ length: 30 }, (_, k) => ({
    t: k / 10,
    onIce: k >= 10 && k < 20 ? ["a", "b"] : ["a"],
  }));
  assert.equal(presence(frames, 0, "a"), 1);
  assert.equal(presence(frames, 15, "a"), 1);
  assert.ok(presence(frames, 10, "b") < 0.2);
  assert.ok(presence(frames, 12, "b") > presence(frames, 11, "b"));
  assert.equal(presence(frames, 15, "b"), 1);
  assert.ok(presence(frames, 19, "b") < 0.3);
});
test("saves, blocks, posts and whistles get a word", async () => {
  const { mark } = await load();
  const e = (type, outcome, text = "") => ({ type, outcome, text, x: 1, y: 2, to: { x: 5, y: 6 } });
  assert.deepEqual(mark(e("shot", "saved")), { text: "Save", x: 5, y: 6 });
  assert.equal(mark(e("shot", "blocked")).text, "Block");
  assert.equal(mark(e("shot", "missed", "A hits the post, slap shot.")).text, "Post");
  assert.equal(mark(e("shot", "missed")).text, "Wide");
  assert.equal(mark(e("stoppage", undefined, "Offside.")).text, "Offside");
  assert.equal(mark(e("shot", "goal")), null, "a goal has its own banner");
  assert.equal(mark(e("pass", "complete")), null);
});
test("discs overlap less and defenders are drawn facing the puck, from the same frames", async () => {
  const { LiveMatch, labGame, motion, summary } = await load();
  const s = labGame("league", 5);
  const game = new LiveMatch(s, true);
  game.run(12000, () => {});
  const m = summary([motion(s, game.take().frames)]);
  assert.ok(
    m["frames where the drawn discs overlap, %"] < m["frames with skaters within 4.7 ft, %"] - 5,
  );
  assert.ok(
    m["defender drawn with the back to the puck, %"] <
      m["defender travels with the back to the puck, %"] / 2,
  );
  assert.ok(
    m["the same without skaters leaving, %"] < m["frames with more than five of a club, %"] / 3,
  );
});
