// Set plays after a won draw: which one is chosen, where players go and what a better centre brings.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    await import("../../src/renderer/engine/draws.mts"),
    await import("../../src/renderer/sim/engine/contract.mts"),
    await import("../../src/renderer/sim/engine/registry.mts"),
    await import("../../scripts/simlab.mjs"),
  );
const keys = ["drawAttack", "drawNeutral", "drawOwn"];
const unit = { point: 75, wing: 80, outlet: 72, protect: false, x: -20 };

test("a play follows the club's choice, and no choice leaves the draw alone", async () => {
  const x = await load();
  const none = () => assert.fail("no luck is used without a play");
  for (const [k, zone] of [
    ["drawAttack", "attack"],
    ["drawNeutral", "neutral"],
    ["drawOwn", "own"],
  ]) {
    const t = { ...x.defaultTactics };
    delete t[k];
    assert.equal(x.pickPlay(t, zone, unit, none), null);
    assert.equal(x.pickPlay({ ...t, [k]: "Hold the puck" }, zone, unit, none), null);
    for (const play of x.tacticChoices[k].slice(2)) {
      assert.equal(x.pickPlay({ ...t, [k]: play }, zone, unit, none), play);
      for (const s of [1, -1])
        for (let slot = 0; slot < 5; slot++) {
          const spot = x.playSpot(play, slot, s);
          if (spot) assert.ok(Math.abs(spot[0]) <= 86 && Math.abs(spot[1]) <= 39, play);
          // Mirrored for the other dot, so neither side of the ice has the better play
          const twin = x.playSpot(play, [2, 1, 0, 4, 3][slot], -s);
          assert.deepEqual(twin && [twin[0], twin[1] + 0], spot && [spot[0], 0 - spot[1] + 0]);
        }
    }
  }
  const up = { ...x.defaultTactics, drawNeutral: "Quick up the wing" };
  assert.equal(x.pickPlay(up, "neutral", { ...unit, x: 20 }, none), null, "no ice left to pass up");
});
test("the assistant suits the play to the players and the score", async () => {
  const x = await load();
  const count = (zone, u, play) => {
    let n = 0;
    for (let i = 0; i < 200; i++)
      n += Number(x.pickPlay(x.defaultTactics, zone, { ...unit, ...u }, () => i / 200) === play);
    return n;
  };
  assert.ok(
    count("attack", { point: 88, wing: 72 }, "Point shot") >
      2 * count("attack", { point: 66, wing: 88 }, "Point shot"),
  );
  assert.ok(
    count("own", { protect: true }, "Clear the zone") >
      3 * count("own", { protect: false }, "Clear the zone"),
  );
});
test("a better centre wins more cleanly, and a game runs the plays it says", async () => {
  const x = await load();
  assert.ok(x.cleanChance(15) > x.cleanChance(0) && x.cleanChance(0) > x.cleanChance(-15));
  let better = 0,
    normal = 0;
  // Over 360 games it is 1.30 times as many on 0.16.0 and 1.25 on 0.17.0. With 24 games that varies
  // by about 0.07, so only the direction is certain here.
  for (let n = 0; n < 24; n++)
    for (const boost of [0, 25]) {
      const s = x.labGame("league", 40 + n * 23);
      for (const t of s.teams)
        Object.assign(t.tactics, {
          drawAttack: "Point shot",
          drawNeutral: "Dump it in",
          drawOwn: "Behind the net",
        });
      for (const p of s.teams[0].players)
        if (p.position === "C") p.ratings.faceoffs = Math.min(99, p.ratings.faceoffs + boost);
      const plays = (await x.engine().result(s)).events.filter((e) => e.play);
      for (const e of plays) {
        assert.equal(e.type, "faceoff");
        assert.ok(e.text.endsWith(e.play + "."));
        const own = e.x * (e.side === "home" ? 1 : -1) * (e.period % 2 ? 1 : -1);
        assert.equal(
          e.play,
          { attack: "Point shot", neutral: "Dump it in", own: "Behind the net" }[x.drawZone(own)],
        );
      }
      const home = plays.filter((e) => e.side === "home").length;
      if (boost) better += home;
      else normal += home;
    }
  assert.ok(better > normal, normal + " and " + better);
});
test("on 0.13.0, a game without the new choices plays as on 0.12.0", async () => {
  const x = await load();
  const old = x.engineFor({ id: "blue-line-live", version: "0.12.0" });
  for (const n of [5, 300]) {
    const s = x.labGame("league", n);
    for (const t of s.teams) for (const k of keys) delete t.tactics[k];
    const [a, b] = [
      await old.result(s),
      await x.engineFor({ id: "blue-line-live", version: "0.13.0" }).result(s),
    ];
    assert.deepEqual([b.events, b.final], [a.events, a.final]);
  }
});
