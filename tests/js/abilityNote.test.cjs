const test = require("node:test");
const assert = require("node:assert/strict");
const { setup } = require("../fixtures/engine/blue-line-live-0.29.0-receiver.json");

test("#160 selected shot notes require the actual live blocker or goalie modifier", async () => {
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const { abilityNote } = await import("../../src/renderer/sim/match/abilityNote.mts");
  const engine = engineFor({ id: "blue-line-live", version: "0.29.0" }).info;
  const input = structuredClone(setup);
  for (const team of input.teams)
    for (const p of team.players)
      p.abilities = [{ key: p.position === "G" ? "smother" : "block", tier: 1 }];
  const live = new LiveMatch(structuredClone(input), true);
  const game = { id: input.matchId, home: input.teams[0].clubId, away: input.teams[1].clubId };
  const actions = new Map();
  // Independently witness the ability reads on the actual attempt and resolution.
  let reads;
  for (const t of live.teams)
    for (const p of t.roster) {
      const a = p.a.bind(p);
      p.a = (key) => {
        const value = a(key);
        if (reads && value) reads.add(p.id + "/" + key);
        return value;
      };
    }
  const shots = new WeakMap(),
    { fire, flyShot } = live;
  live.fire = function (...args) {
    reads = new Set();
    fire.apply(this, args);
    if (this.flight?.kind === "shot") shots.set(this.flight, reads);
    reads = null;
  };
  live.flyShot = function (a) {
    reads = shots.get(a);
    const start = this.events.length;
    flyShot.call(this, a);
    for (const e of this.events.slice(start)) if (e.type === "shot") actions.set(e, reads);
    reads = null;
  };
  live.run(Infinity, () => {});
  const before = structuredClone(live.events);
  const match = {
    engine,
    setup: input,
    recorded: false,
    time: live.time,
    seen: live.time,
    events: () => live.events,
  };
  const counts = { blocked: 0, saved: 0 };
  for (const [e, trace] of actions) {
    const side = e.side === "home" ? "away" : "home",
      open = { match, side, game },
      club = game[side];
    const note = abilityNote(open, club, e);
    if (e.outcome !== "saved" && e.outcome !== "blocked") {
      assert.equal(note, undefined);
      continue;
    }
    const block = e.outcome === "blocked";
    assert.ok(trace.has(e.other + "/" + (block ? "block" : "smother")));
    assert.match(note, block ? /Shot blocker.*lane/ : /Smother.*after this save/);
    assert.equal(abilityNote({ ...open, side: e.side }, game[e.side], e), undefined);
    counts[e.outcome]++;
  }
  assert.ok(counts.blocked > 0 && counts.saved > 0);
  assert.deepEqual(live.events, before);
});

test("#160 no hints for archives, spectators, demos, hidden plays, other engines or missing skills", async () => {
  const { abilityNote } = await import("../../src/renderer/sim/match/abilityNote.mts");
  const input = structuredClone(setup),
    [home, away] = input.teams;
  const p = home.players.find((p) => p.position === "G");
  p.abilities = [{ key: "smother", tier: 3 }];
  const e = { t: 20, type: "shot", outcome: "saved", side: "away", other: p.id };
  const game = { id: input.matchId, home: home.clubId, away: away.clubId };
  const match = {
    engine: { id: "blue-line-live", version: "0.29.0", preview: false },
    setup: input,
    recorded: false,
    time: 20,
    seen: 21,
    events: () => [e],
  };
  const open = { match, game, side: "home" };
  const note = (patch = {}, club = game.home, event = e) =>
    abilityNote({ ...open, ...patch }, club, event);
  assert.match(note(), /Smother/);
  assert.equal(note({}, game.away), undefined);
  assert.equal(note({ game: undefined }), undefined);
  assert.equal(note({ side: null }), undefined);
  assert.equal(note({ game: { ...game, id: "other" } }), undefined);
  assert.equal(note({}, game.home, { ...e }), undefined);
  for (const patch of [
    { time: 19 },
    { seen: 19 },
    { recorded: true },
    { engine: { ...match.engine, preview: true } },
    { engine: { ...match.engine, version: "0.25.0" } },
    { engine: { ...match.engine, version: "0.30.0" } },
  ])
    assert.equal(note({ match: { ...match, ...patch } }), undefined);
  for (const type of ["faceoff", "shootout", "goal", "pass"]) {
    e.type = type;
    assert.equal(note(), undefined);
  }
  e.type = "shot";
  for (const skills of [
    undefined,
    [],
    [{ key: "reflex", tier: 3 }],
    [{ key: "smother", tier: 0 }],
    [...p.abilities, ...p.abilities],
  ]) {
    p.abilities = skills;
    assert.equal(note(), undefined);
  }
});

test("#160 the live controller hides buffered plays until seen and restores notes in instant replay", async (t) => {
  const { abilityNote } = await import("../../src/renderer/sim/match/abilityNote.mts");
  const { MatchController } = await import("../../src/renderer/sim/match/controller.mts");
  const { engineFor } = await import("../../src/renderer/sim/engine/registry.mts");
  const engine = engineFor({ id: "blue-line-live", version: "0.29.0" });
  const input = structuredClone(setup),
    [home, away] = input.teams;
  for (const p of home.players) if (p.position === "G") p.abilities = [{ key: "smother", tier: 1 }];
  const match = await MatchController.open(engine, input, { mode: "Instant", autoReplay: false });
  t.after(() => match.close());
  const game = { id: input.matchId, home: home.clubId, away: away.clubId };
  const open = { match, game, side: "home" };
  match.play(true);
  for (let i = 0; i < 100 && !match.over; i++) match.tick(0.25);
  assert.ok(match.over);
  const e = match
    .events()
    .find((x) => x.type === "shot" && x.outcome === "saved" && x.side === "away");
  assert.ok(e);
  const report = structuredClone(match.report),
    events = structuredClone(match.tape.events);
  const note = () => abilityNote(open, home.clubId, e);
  assert.match(note(), /Smother/);
  match.seek(0);
  assert.equal(note(), undefined);
  match.watch(e);
  assert.equal(note(), undefined);
  for (let i = 0; i < 900 && match.replay && match.time < e.t; i++) match.tick(1 / 30);
  assert.ok(match.replay);
  assert.match(note(), /Smother/);
  match.endReplay();
  assert.equal(note(), undefined);
  assert.deepEqual(match.report, report);
  assert.deepEqual(match.tape.events, events);
});
