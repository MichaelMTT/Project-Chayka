const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all([
      import("../../src/renderer/engine/live.mts"),
      import("../../src/renderer/engine/systems.mts"),
      import("../../src/renderer/sim/engine/contract.mts"),
      import("../../src/renderer/sim/engine/registry.mts"),
      import("../../src/renderer/sim/franchise/create.mts"),
      import("../../src/renderer/sim/franchise/lines.mts"),
      import("../../scripts/simlab.mjs"),
      import("../../scripts/motionlab.mjs"),
    ])),
  );
const shapelab = () => import("../../scripts/shapelab.mjs");
const seeds = [1, 2, 3];
async function watch(x, change) {
  const list = [];
  for (const seed of seeds) {
    const setup = x.labGame("league", seed);
    for (const t of setup.teams) {
      t.tactics = { ...x.defaultTactics };
      delete t.adapts;
    }
    change?.(setup.teams[0].tactics);
    const game = await x.engine().open(setup);
    list.push([setup, (await game.advance(Infinity)).frames]);
  }
  return list;
}

test("skaters keep off each other and do not turn back without a reason", async () => {
  const x = await load();
  const n = x.summary((await watch(x)).map(([s, f]) => x.motion(s, f)));
  const of = (k) => n[Object.keys(n).find((name) => name.startsWith(k))];
  // 0.16.0 has about 15% and 52%.
  assert.ok(of("frames with a skater and two teammates") < 9, "bunched " + JSON.stringify(n));
  assert.ok(of("frames where the drawn discs overlap") < 38, "overlap " + JSON.stringify(n));
  assert.ok(of("the same with one carrier in one zone") < 2.5, "turning " + JSON.stringify(n));
  assert.equal(of("jumps over 4.5 ft"), 0);
});

test("everyone goes over the boards at a place of their own", async () => {
  const { LiveMatch, labGame } = await load();
  const game = new LiveMatch(labGame("league", 4), false);
  let groups = 0;
  while (!game.done && groups < 60) {
    const before = new Map(game.teams.flatMap((t) => t.ice).map((p) => [p, p.shiftStart]));
    game.run(game.tick + 1, () => {});
    for (const t of game.teams) {
      const fresh = t.ice.filter((p) => !before.has(p) && p.y < -38);
      if (fresh.length < 2) continue;
      groups++;
      for (const p of fresh)
        for (const q of fresh)
          assert.ok(p === q || Math.abs(p.x - q.x) > 3.5, `${p.name} and ${q.name} on one spot`);
    }
  }
  assert.ok(groups > 20);
});

test("a pair does not leave while the other club has the puck in its own end", async () => {
  const { LiveMatch, labGame } = await load();
  let changes = 0;
  for (const seed of seeds) {
    const game = new LiveMatch(labGame("league", seed), false);
    while (!game.done) {
      const state = game.teams.map((t) => ({
        pair: t.pair,
        deep: game.holder?.i === 1 - t.i && game.puck.x * game.dir(t.i) > 47,
      }));
      const live = game.phase === "play";
      game.run(game.tick + 1, () => {});
      if (!live || game.phase !== "play") continue;
      game.teams.forEach((t, i) => {
        if (t.pair === state[i].pair || t.special) return;
        changes++;
        assert.ok(!(state[i].deep && game.holder?.i === 1 - t.i), `tick ${game.tick}`);
      });
    }
  }
  assert.ok(changes > 30);
});

test("forechecks stand the way their names say", async () => {
  const x = await load(),
    { shapes, summary } = await shapelab();
  const look = async (forecheck) => {
    const n = summary(
      (await watch(x, (t) => (t.forecheck = forecheck))).map(([s, f]) => shapes(s, f)),
    );
    const list = (k) => n[Object.keys(n).find((name) => name.startsWith(k))];
    return {
      forwards: list("forecheck: forwards from").split(" ").map(Number),
      backs: list("forecheck: defensemen").split(" ").map(Number),
    };
  };
  const [one, two, trap] = await Promise.all(["1-2-2", "2-1-2", "1-3-1"].map(look));
  assert.ok(two.forwards[1] > one.forwards[1] + 2, JSON.stringify({ one, two }));
  assert.ok(trap.forwards[2] < one.forwards[2] - 3, JSON.stringify({ one, trap }));
  // One defenseman joins the line across the middle and the other stays home.
  assert.ok(trap.backs[0] - trap.backs[1] > one.backs[0] - one.backs[1] + 3, JSON.stringify(trap));
});

test("a harder forecheck wins more pucks and hits more", async () => {
  const x = await load();
  const n = { won: 0, hits: 0 };
  // 24 games gave 13 to 152 more hits, depending on the seeds. See docs/validation/M52.md.
  for (let seed = 1; seed <= 48; seed++) {
    const play = async (forecheck) => {
      const s = x.labGame("league", seed);
      for (const t of s.teams) {
        t.tactics = { ...x.defaultTactics };
        delete t.adapts;
      }
      s.teams[0].tactics.forecheck = forecheck;
      const { teams } = (await x.engine().result(s)).final;
      return teams[0];
    };
    const [a, b] = [await play("1-2-2"), await play("2-1-2")];
    n.won += b.takeaways - a.takeaways;
    n.hits += b.hits - a.hits;
  }
  assert.ok(n.hits > 48, "hits " + n.hits);
  assert.ok(n.won > 0, "takeaways " + n.won);
});

test("every system gives something and takes something", async () => {
  const { answer, deepCheck, legs, readPass, readPowerPlay, defaultTactics, tacticChoices } =
    await load();
  const t = (o) => ({ ...defaultTactics, ...o });
  const hard = t({ forecheck: "2-1-2" }),
    soft = t({ forecheck: "1-1-3" });
  assert.ok(deepCheck(hard, t({}))[0] > 0 && legs(hard) > 1);
  assert.ok(deepCheck(soft, t({}))[0] < 0 && legs(soft) < 1);
  // A reverse beats two hunters and is slow against one.
  const reverse = t({ breakout: "Reverse" });
  assert.ok(deepCheck(hard, reverse)[0] < deepCheck(hard, t({}))[0]);
  assert.ok(deepCheck(t({}), reverse)[0] > deepCheck(t({}), t({}))[0]);
  assert.ok(readPass(t({ neutralZone: "1-3-1" }), 0, true) > readPass(t({}), 0, true));
  for (const penaltyKill of ["Diamond", "Wedge"]) {
    const [high, low] = [40, 75].map((at) => readPowerPlay(t({ penaltyKill }), at));
    assert.ok(high * low < 0, penaltyKill);
  }
  // The bench answers only with choices every coach has.
  const seen = [];
  for (const diff of [-3, -1, 0, 1, 4])
    for (const left of [3000, 1100, 300])
      for (const robbed of [0, 5]) {
        const a = answer(t({}), hard, { diff, left, robbed });
        for (const [k, v] of Object.entries(a ?? {})) assert.ok(tacticChoices[k].includes(v));
        seen.push(JSON.stringify(a));
      }
  assert.equal(answer(t({}), t({}), { diff: 0, left: 1800, robbed: 0 }), null);
  assert.ok(new Set(seen).size > 3);
});

test("the other bench reacts during a game, and never without the field", async () => {
  const x = await load();
  let reacted = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const s = x.labGame("league", seed);
    s.teams[0].adapts = true;
    delete s.teams[1].adapts;
    const game = await x.engine().open(s);
    const { events } = await game.advance(Infinity);
    const said = events.filter((e) => e.type === "coaching" && /change their system/.test(e.text));
    reacted += said.length;
    assert.ok(said.every((e) => e.side === "home"));
    const { events: _, ...watched } = game.report();
    const { events: __, ...simulated } = await x.engine().result(s);
    assert.deepEqual(simulated, watched);
  }
  assert.ok(reacted > 3, "reacted " + reacted);
  const l = x.createLeague({ ...x.defaultConfig(), seed: 9 });
  const g = l.schedule.find((k) => k.home === l.user || k.away === l.user);
  for (const t of x.setupFor(l, g).teams) assert.equal(!!t.adapts, t.clubId !== l.user);
});
