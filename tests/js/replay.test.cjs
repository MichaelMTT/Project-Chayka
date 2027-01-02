const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { Worker } = require("node:worker_threads");
const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "engine/registry",
        "engine/digest",
        "engine/pool",
        "engine/contract",
        "franchise/replay",
        "franchise/create",
        "franchise/lines",
        "match/controller",
      ].map((f) => import(sim + f + ".mts")),
    )),
  );
const games = (x) => {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 77,
  });
  return { l, setups: l.schedule.slice(0, 6).map((g) => x.setupFor(l, g)) };
};
const versions = [
  { id: "blue-line-live", version: "0.2.0" },
  { id: "blue-line-preview", version: "1" },
];

test("real threads run mixed jobs for different engines at the same time", async () => {
  const x = await load(),
    { setups } = games(x);
  const threads = [];
  const make = () => {
    const w = new Worker(path.join(__dirname, "support/browser-worker.mjs"));
    threads.push(w);
    const shim = {
      onmessage: null,
      onerror: null,
      postMessage: (d) => w.postMessage(d),
      terminate: () => w.terminate(),
    };
    w.on("message", (data) => shim.onmessage({ data }));
    w.on("error", (e) => shim.onerror(e));
    return shim;
  };
  const engines = [x.engine(), ...versions.map(x.engineFor)];
  const pools = engines.map((e) => x.pooled(e, make, 2));
  try {
    const jobs = setups.slice(0, 4).flatMap((s) => pools.map((p, i) => [s, p, engines[i]]));
    const reports = await Promise.all(jobs.map(([s, p]) => p.result(s)));
    assert.ok(threads.length > 3);
    for (const [k, [s, , e]] of jobs.entries()) {
      assert.deepEqual(reports[k].engine, e.info);
      assert.equal(x.digest(reports[k]), x.digest(await e.result(s)));
    }
    const lost = x.pooled({ ...x.engine(), info: { ...x.engine().info, version: "9" } }, make, 1);
    await assert.rejects(lost.result(setups[0]), /not in this build/);
  } finally {
    await Promise.all(threads.map((w) => w.terminate()));
  }
});

test("a recording opens only if it is the same game, not just the same score", async () => {
  const x = await load(),
    { l, setups } = games(x);
  for (const e of [x.engine(), ...versions.map(x.engineFor)]) {
    const r = await e.result(setups[0]);
    const a = x.archive(l, l.schedule[0], setups[0], [], r);
    assert.deepEqual(a.engine, { id: e.info.id, version: e.info.version });
    assert.equal((await x.verify(a, x.engineFor)).info.version, e.info.version);
    // Watching gives the same fingerprint as the quick result.
    const s = await e.open(setups[0]);
    while (!(await s.advance(s.time + 300)).done);
    assert.equal(x.digest(s.report()), a.digest);
    // From before digests
    const { digest: _, ...old } = a;
    assert.ok(await x.verify(old, x.engineFor));
    // Same score, other game
    await assert.rejects(
      x.verify({ ...a, digest: a.digest.slice(0, -1) + "x" }, x.engineFor),
      /different game/,
    );
    await assert.rejects(x.verify({ ...a, score: [99, 0] }, x.engineFor), /different game/);
    // A digest made by a later recipe cannot be compared, so the score decides.
    assert.ok(await x.verify({ ...a, digest: "2:abc" }, x.engineFor));
  }
});

test("a missing version says so and keeps the result", async () => {
  const x = await load(),
    { l, setups } = games(x);
  const a = x.archive(l, l.schedule[0], setups[0], [], await x.engine().result(setups[0]));
  await assert.rejects(
    x.verify({ ...a, engine: { id: "blue-line-live", version: "0.1.0" } }, x.engineFor),
    /0\.1\.0.*result is kept/s,
  );
});

test("a digest notices a change to one statistic or event", async () => {
  const x = await load(),
    { setups } = games(x);
  const r = await x.engine().result(setups[1]),
    base = x.digest(r);
  const change = (f) => {
    const n = structuredClone(r);
    f(n);
    return x.digest(n);
  };
  assert.equal(
    change(() => {}),
    base,
  );
  assert.notEqual(
    change((n) => Object.values(n.final.players)[0].hits++),
    base,
  );
  assert.notEqual(
    change((n) => n.events.reverse()),
    base,
  );
  assert.notEqual(
    change((n) => (n.events.findLast((e) => e.type !== "pass").t += 0.1)),
    base,
  );
});

test("a recording takes no coaching", async () => {
  const x = await load(),
    { setups } = games(x);
  const c = await x.MatchController.open(x.engine(), setups[0], { log: [] });
  await assert.rejects(c.send("home", { type: "timeout" }), /recording/);
  c.close();
});

test("#169 a saved coached game rejects a missing timeout even when the score matches", async () => {
  const x = await load();
  const saved = require("../fixtures/engine/blue-line-live-0.29.0-coached.json");
  const played = x.engineFor(saved.engine);
  const { l } = games(x);
  const result = await played.result(saved.setup, saved.log);
  assert.deepEqual(result.score, saved.report.score);
  const recording = x.archive(
    l,
    { id: saved.setup.matchId, date: l.schedule[0].date },
    saved.setup,
    saved.log,
    result,
  );
  const restored = JSON.parse(JSON.stringify(recording));
  assert.equal(await x.verify(restored, x.engineFor), played);

  const withoutTimeout = restored.log.filter((entry) => entry.command.type !== "timeout");
  assert.equal(withoutTimeout.length, restored.log.length - 1);
  const altered = await played.result(restored.setup, withoutTimeout);
  assert.deepEqual(altered.score, restored.score);
  await assert.rejects(
    x.verify({ ...restored, log: withoutTimeout }, x.engineFor),
    /different game.*result is kept/,
  );
  assert.deepEqual(restored, recording);
});
test("a rewind cannot revive a different recording under the same key", async () => {
  const x = await load();
  const { l, setups } = games(x);
  const g = l.schedule[0];
  const r = await x.engine().result(setups[0]);
  const a = x.archive(l, g, setups[0], [], r);
  assert.equal(x.matchesRecording(l, a), false, "unplayed after restore");
  g.result = { score: r.score, engine: r.engine.id + " " + r.engine.version };
  assert.ok(x.matchesRecording(l, { ...a, digest: undefined }), "legacy result");
  assert.equal(x.matchesRecording(l, { ...a, score: [100, 0] }), false);
  const legacy = { ...a, digest: undefined };
  assert.equal(
    x.matchesRecording(l, { ...legacy, engine: { ...a.engine, version: "other" } }),
    false,
  );
  assert.equal(x.matchesRecording(l, { ...legacy, engine: { ...a.engine, id: "other" } }), false);
  assert.equal(x.matchesRecording(l, { ...legacy, score: [0, 100] }), false);
  const b = { ...a, digest: "1:other" };
  x.bindRecording(l, b);
  const reopened = JSON.parse(JSON.stringify(l));
  assert.equal(x.matchesRecording(reopened, a), false, "failed replacement, even at equal score");
  assert.equal(x.matchesRecording(reopened, { ...b, digest: undefined }), false);
  assert.ok(x.matchesRecording(reopened, b), "successful replacement");
  assert.equal(x.matchesRecording(reopened, { ...b, key: "other/" + g.id }), false);
  assert.equal(x.matchesRecording(reopened, { ...b, date: "other" }), false);
  assert.equal(
    x.matchesRecording(reopened, { ...b, setup: { ...b.setup, matchId: "other" } }),
    false,
  );
  for (const location of ["affiliate", "preseason", "cup"]) {
    const n = structuredClone(l);
    n.schedule = [];
    const game = structuredClone(g);
    delete game.result.replayDigest;
    if (location === "affiliate") n.affiliate.schedule = [game];
    if (location === "preseason") n.preseason = { games: [game] };
    if (location === "cup")
      n.cup = { games: [{ id: g.id, date: g.date, stage: "Group", score: r.score }] };
    x.bindRecording(n, b);
    assert.ok(x.matchesRecording(n, b), location);
    assert.equal(x.matchesRecording(n, a), false, location);
  }
});

test("#169 a line swap sent on the paused opening frame replays in the saved order", async () => {
  const x = await load();
  const {
    l,
    setups: [setup],
  } = games(x);
  const engine = x.engine();
  const original = structuredClone(setup);
  const lines = structuredClone(setup.teams[1].lines);
  const [one, two] = lines.forwards;
  [one[0], two[0]] = [two[0], one[0]];
  const live = await engine.open(setup);
  const first = await live.advance(0);
  const log = [];
  for (const command of [
    { type: "lines", lines },
    { type: "tactics", tactics: {} },
  ]) {
    const { at, side, status } = await live.send("away", command);
    assert.equal(status, "accepted");
    assert.equal(at, 0);
    log.push({ at, side, command });
  }
  await live.advance(60);
  const later = await live.send("home", { type: "timeout" });
  assert.equal(later.status, "accepted");
  log.push({ at: later.at, side: later.side, command: later.command });
  await live.advance(Infinity);
  const report = live.report();
  live.close();
  const a = JSON.parse(JSON.stringify(x.archive(l, l.schedule[0], setup, log, report)));
  const standard = await engine.result(setup, log);
  assert.notEqual(x.digest(standard), a.digest);
  const scripted = x.archive(l, l.schedule[0], setup, log, standard);
  assert.equal(await x.verify(scripted, x.engineFor), engine);
  assert.equal(await x.verify({ ...scripted, digest: undefined }, x.engineFor), engine);
  const route = await x.verify(a, x.engineFor);
  const replay = await route.open(a.setup, a.log);
  const start = await replay.advance(0);
  assert.deepEqual(start.frames, first.frames);
  assert.deepEqual(start.states, first.states);
  const end = await replay.advance(Infinity);
  assert.deepEqual([...start.events, ...end.events], report.events);
  assert.equal(x.digest(replay.report()), a.digest);
  replay.close();
  assert.deepEqual(a.setup, original);
  assert.deepEqual(a.log, log);
  await assert.rejects(x.verify({ ...a, digest: a.digest + "x" }, x.engineFor), /different game/);
  await assert.rejects(x.verify({ ...a, score: [100, 0] }, x.engineFor), /different game/);
});
