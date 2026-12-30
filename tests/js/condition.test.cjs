const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "lines", "records", "season", "storage", "condition", "upgrade"].map(
        (n) => import(f + "franchise/" + n + ".mts"),
      ),
    )),
    await import(f + "engine/liveEngine.mts"),
    await import(f + "engine/digest.mts"),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
const skip = (x, l) => (l.date = l.schedule[0].date);

test("a game sheet carries rest, staff, familiarity and the injury rule", async () => {
  const x = await load(),
    l = small(x);
  skip(x, l);
  const g = l.schedule[0];
  const s = x.setupFor(l, g);
  assert.deepEqual(s.teams[0].staff, x.benchStaff(l, g.home));
  assert.equal(s.rules.injuries, true);
  assert.deepEqual(new Set(s.teams[0].chemistry.forwards), new Set([36]));
  assert.ok(s.teams[0].players.every((p) => p.freshness === 100));
  const club = l.clubs.find((c) => c.id === g.home);
  for (let i = 0; i < 25; i++) x.playedTogether(club, club.lines);
  const known = x.familiarity(club, club.lines.forwards[0]);
  assert.ok(known > 58 && known <= 64);
  const [a, b] = club.lines.forwards;
  [a[0], b[0]] = [b[0], a[0]];
  assert.equal(x.familiarity(club, a), 36, "a changed line starts again");
  assert.equal(x.familiarity(club, club.lines.forwards[2]), known);
});

test("playing yesterday tires a club, and its backup is fresher", async () => {
  const x = await load(),
    l = small(x);
  const g = l.schedule[0],
    r = await x.liveEngine.result(x.setupFor(l, g));
  l.date = g.date;
  const setup = x.setupFor(l, g);
  // Keep the same players available for the next-day fatigue comparison.
  r.injuries = [];
  r.suspensions = [];
  x.recordGame(l, g, r, setup);
  assert.equal(x.freshness(l, g.home, x.addDays(g.date, 1)), 94);
  assert.equal(x.freshness(l, g.home, x.addDays(g.date, 2)), 98);
  assert.equal(x.freshness(l, g.home, x.addDays(g.date, 5)), 100);
  l.date = x.addDays(g.date, 1);
  const club = l.clubs.find((c) => c.id === g.home),
    sheet = x.sheetFor(l, club);
  const of = (id) => sheet.players.find((p) => p.id === id).freshness;
  const [played] = g.result.goalies;
  assert.ok(of(played) < 94);
  assert.equal(of(sheet.lines.goalies.find((id) => id !== played)), 100);
  assert.equal(of(sheet.lines.forwards[0][0]), 94);
});

test("a suspension is served in club games and keeps the player out of the lines", async () => {
  const x = await load(),
    l = small(x);
  const own = l.schedule.filter((g) => [g.home, g.away].includes(l.user));
  const play = async (g, suspensions) => {
    l.date = g.date;
    const s = x.setupFor(l, g),
      r = await x.liveEngine.result(s);
    r.injuries = [];
    r.suspensions = suspensions;
    x.recordGame(l, g, r, s);
    return s;
  };
  const id = x.clubOf(l, l.user).lines.forwards[0][1];
  await play(own[0], [{ player: id, games: 2, reason: "Boarding" }]);
  assert.deepEqual(l.players[id].suspension, { reason: "Boarding", games: 2 });
  assert.ok(l.moves.some((m) => m.kind === "Suspension"));
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(saved.players[id].suspension.games, 2, "kept in the save");
  const out = (s) => !s.teams.some((t) => t.players.some((p) => p.id === id));
  assert.ok(out(await play(own[1], [])));
  assert.equal(l.players[id].suspension.games, 1);
  assert.ok(out(await play(own[2], [])));
  assert.equal(l.players[id].suspension, null);
  assert.ok(!out(await play(own[3], [])), "back in the next game");
});

test("the decision goes to the goalie in net for the winning goal", async () => {
  const x = await load(),
    l = small(x),
    g = l.schedule[0],
    setup = x.setupFor(l, g);
  const r = await x.liveEngine.result(setup);
  const [h1, h2] = setup.teams[0].lines.goalies,
    [a1] = setup.teams[1].lines.goalies;
  const goal = (side) => ({ type: "goal", side });
  Object.assign(r, { score: [2, 4], finish: "REG" });
  r.final.goalies = [h2, a1];
  const change = { type: "goalie-change", side: "home", player: h2 };
  r.events = [goal("away"), goal("away"), goal("away"), change, goal("home"), goal("home")];
  r.events.push(goal("away"));
  assert.deepEqual(x.goaliesOfRecord(r, setup), [h1, a1]);
  r.events = [goal("away"), change, goal("home"), goal("away"), goal("home"), goal("away")];
  r.events.push(goal("away"));
  assert.deepEqual(x.goaliesOfRecord(r, setup), [h2, a1]);
});

test("a career saved by the first version opens, and upgrading twice changes nothing", async () => {
  const x = await load(),
    l = small(x);
  // Affiliates join an old career at its next camp.
  l.affiliate = { ...l.affiliate, schedule: [] };
  const old = structuredClone(l);
  l.config.nhlRules = false;
  old.schema = 1;
  for (const p of Object.values(old.players)) delete p.suspension;
  for (const c of old.clubs) delete c.together;
  for (const k of ["hearings", "sheets", "conditions", "affiliate"]) delete old[k];
  const before = JSON.stringify(old);
  const next = x.checkLeague(old);
  assert.equal(JSON.stringify(old), before, "the original is not touched");
  assert.equal(next.schema, 15);
  assert.deepEqual(x.upgrade(next), next);
  // Apart from the new rating scale, which has its own tests, nothing else differs.
  const rest = (v) => ({
    ...v,
    news: 0,
    serial: 0,
    players: Object.values(v.players).map((p) => ({ ...p, ratings: 0, potential: 0, growth: 0 })),
  });
  assert.deepEqual(rest(next), rest(l));
  const g = next.schedule[0];
  next.date = g.date;
  assert.ok((await x.liveEngine.result(x.setupFor(next, g))).score);
  assert.throws(() => x.checkLeague({ ...l, schema: 99 }), /Unknown format/);
});

test("a coached game is the same whether watched or played at once with the same commands", async () => {
  const x = await load(),
    l = small(x),
    g = l.schedule[0],
    setup = x.setupFor(l, g);
  const game = await x.liveEngine.open(setup);
  const lines = structuredClone(setup.teams[0].lines);
  lines.forwards.reverse();
  await game.advance(400);
  const log = [];
  const send = async (command) => {
    const r = await game.send("home", command);
    log.push({ at: r.at ?? game.time, side: "home", command });
    return r;
  };
  await send({
    type: "tactics",
    tactics: { ...setup.teams[0].tactics, forecheck: "2-3", shooting: "Shoot on sight" },
  });
  await game.advance(1500.5);
  await send({ type: "lines", lines });
  let b;
  for (let t = 1600; !b?.done; t += 91) b = await game.advance(t);
  assert.equal(log.length, 2);
  const again = await x.liveEngine.result(setup, log);
  assert.equal(x.digest(again), x.digest(game.report()));
  assert.notEqual(
    x.digest(again),
    x.digest(await x.liveEngine.result(setup)),
    "they had an effect",
  );
});

test("sending someone through waivers never blocks the calendar", async () => {
  const x = Object.assign({}, await load(), await import(f + "franchise/market.mts"));
  const l = small(x);
  l.date = l.schedule.find((g) => [g.home, g.away].includes(l.user)).date;
  for (const p of x.roster(l, l.user, "minors").slice(0, 3)) p.status = "club";
  assert.match(x.blocker(l).text, /limit/);
  const n = x.assistantRoster(l);
  assert.equal(x.blocker(n), null);
  for (const w of n.waivers)
    assert.ok(!x.sheetFor(n, x.clubOf(n, n.user)).players.some((p) => p.id === w.playerId));
});

test("a club finds twenty players even when nobody at a position is free", async () => {
  const x = await load(),
    l = small(x);
  const until = x.addDays(l.date, 60);
  for (const p of Object.values(l.players))
    if (p.position === "G" && p.status !== "pool") p.injury = { description: "Knee", until };
  const id = l.clubs.find((c) => c.id !== l.user).id;
  x.upkeep(l, id);
  assert.ok(x.repairLines(l, x.clubOf(l, id)).lines);
});
