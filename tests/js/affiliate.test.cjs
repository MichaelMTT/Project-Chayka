const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "lines",
        "affiliate",
        "affiliateClubs",
        "season",
        "storage",
        "records",
        "market",
        "growth",
        "replay",
        "totals",
        "scouting",
      ].map((n) => import(f + "franchise/" + n + ".mts")),
    )),
    await import(f + "engine/liveEngine.mts"),
    await import("../../scripts/quick.mjs"),
    await import(f + "engine/contract.mts"),
  );
const small = (x, more = {}) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3, ...more });
const copy = (v) => JSON.parse(JSON.stringify(v));
const mine = (l) => l.affiliate.schedule.filter((g) => [g.home, g.away].includes(l.user));

test("#151: the default NHL season gives all 32 affiliates 72 games", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 3 });
  assert.equal(l.clubs.length, 32);
  for (const c of l.clubs)
    assert.equal(l.affiliate.schedule.filter((g) => [g.home, g.away].includes(c.id)).length, 72);
  assert.equal(x.viewOf(l).config.games, 72);
});

test("the AHL plays 72 games beside 82, and never twice in a day", async () => {
  const x = await load(),
    l = small(x),
    { schedule } = l.affiliate;
  assert.equal(x.affiliateGames({ config: { games: 82 } }), 72);
  const n = x.affiliateGames(l),
    seen = new Set();
  for (const g of schedule)
    for (const id of [g.home, g.away]) {
      assert.ok(!seen.has(g.date + id));
      seen.add(g.date + id);
    }
  for (const c of l.clubs)
    assert.equal(schedule.filter((g) => [g.home, g.away].includes(c.id)).length, n);
  assert.ok(schedule.every((g) => g.date < x.seasonDates(l.season).playoffs));
});

test("every NHL club has its own AHL club, and invented clubs get invented ones", async () => {
  const x = await load(),
    l = small(x, { clubs: 32, playoffClubs: 16 });
  const names = l.clubs.map((c) => x.affiliateName(l, c));
  assert.equal(new Set(names).size, 32);
  assert.ok(names.every((n) => !l.clubs.some((c) => x.clubName(c) === n)));
  Object.assign(l.clubs[0], { city: "New York", nickname: "Islanders" });
  assert.equal(x.affiliateName(l, l.clubs[0]), "Hamilton Hammers");
  const v = x.affiliateView(l);
  assert.equal(new Set(v.clubs.map((c) => c.short)).size, 32);
});

test("the view shows the minors as rosters and leaves the career alone", async () => {
  const x = await load(),
    l = small(x),
    before = JSON.stringify(l);
  const v = x.affiliateView(l);
  assert.equal(x.affiliateView(l), v);
  assert.equal(x.mainOf(v), l);
  const real = x.roster(v, l.user).filter((p) => !x.isTryout(p.id));
  assert.deepEqual(
    real.map((p) => p.id),
    x.roster(l, l.user, "minors").map((p) => p.id),
  );
  for (const c of v.clubs) assert.ok(x.repairLines(v, c).lines);
  assert.equal(JSON.stringify(l), before);
  assert.throws(() => x.checkLeague(copy(v)), /AHL|usable/);
});

test("lines, ice time and tactics of the affiliate are the user's to set", async () => {
  const x = await load(),
    l = small(x),
    nhl = JSON.stringify(l.clubs),
    v = x.affiliateView(l);
  const lines = structuredClone(x.repairLines(v, x.clubOf(v, l.user)).lines);
  [lines.forwards[0], lines.forwards[3]] = [lines.forwards[3], lines.forwards[0]];
  let n = x.throughAffiliate(l, (a) => x.setLines(a, lines));
  n = x.throughAffiliate(n, (a) => {
    const c = structuredClone(a),
      club = x.clubOf(c, c.user);
    club.iceTime = { forwards: [31, 29, 22, 18], defence: [40, 33, 27], powerPlay: 60 };
    club.tactics.forecheck = club.tactics.forecheck === "Passive" ? "Aggressive" : "Passive";
    club.workload = 45;
    return c;
  });
  assert.equal(JSON.stringify(n.clubs), nhl, "the NHL bench stays as it was");
  assert.equal(JSON.stringify(l.affiliate.benches), "{}");
  const opened = x.checkLeague(copy(n));
  assert.deepEqual(opened, copy(n));
  const g = mine(n)[0],
    team = x.affiliateSetup(n, g).teams[g.home === n.user ? 0 : 1];
  assert.deepEqual(team.lines.forwards, lines.forwards);
  assert.deepEqual(team.iceTime.forwards, [31, 29, 22, 18]);
  assert.equal(team.tactics.forecheck, n.affiliate.benches[n.user].tactics.forecheck);
  assert.equal(team.name, x.affiliateName(n, x.clubOf(n, n.user)));
  // An NHL player cannot be dressed, and Best lines hands the lineup back.
  const wrong = structuredClone(lines);
  wrong.forwards[0][1] = x.roster(n, n.user).find((p) => p.position === "C").id;
  assert.throws(() => x.throughAffiliate(n, (a) => x.setLines(a, wrong)), /with the NHL club/);
  assert.equal(
    x.throughAffiliate(n, (a) => x.setLines(a, null)).affiliate.benches[n.user].lines,
    undefined,
  );
  // Without tactics of its own the affiliate plays as the parent club does.
  const back = x.followTactics(n);
  x.clubOf(back, back.user).tactics.pace = "Fast";
  assert.equal(x.clubOf(x.viewOf(back), back.user).tactics.pace, "Fast");
});

test("an AHL game counts in the AHL only, and is a whole result", async () => {
  const x = await load(),
    l = small(x),
    g = mine(l)[0];
  const before = JSON.stringify([l.stats, l.rng, x.standings(l), l.schedule]);
  const setup = x.affiliateSetup(l, g),
    r = await x.liveEngine.result(setup);
  x.recordFarm(l, g, r, setup);
  assert.equal(JSON.stringify([l.stats, l.rng, x.standings(l), l.schedule]), before);
  const ids = Object.keys(l.affiliate.stats);
  assert.ok(ids.length >= 16);
  assert.ok(ids.every((id) => l.players[id].status === "minors"));
  assert.equal(
    x.affiliateTable(l).reduce((n, t) => n + t.gp, 0),
    2,
  );
  assert.deepEqual(g.result.score, r.score);
  assert.ok(g.result.goalies.length === 2 && g.result.shots[0] > 0);
  assert.throws(() => x.recordFarm(l, g, r, setup), /already/);
  assert.ok(Object.keys(l.affiliate.benches[l.user].together).length >= 7);
  assert.ok(Object.keys(l.affiliate.benches[l.user].recentIce).length > 0);
  assert.deepEqual(x.checkLeague(copy(l)), copy(l));
});

test("a watched AHL game is filed like a simulated one", async () => {
  const x = await load(),
    l = small(x),
    g = mine(l)[0];
  const setup = x.affiliateSetup(l, g),
    r = await x.quickEngine.result(setup);
  const n = x.recordWatched(l, g.id, r, setup);
  assert.equal(mine(l)[0].result, undefined);
  assert.deepEqual(mine(n)[0].result.score, r.score);
  const kept = x.archive(n, mine(n)[0], setup, [], r);
  assert.equal(kept.gameId, g.id);
});

test("AHL injuries and suspensions hit the real player and are served there", async () => {
  const x = await load(),
    l = small(x),
    [g, next] = mine(l),
    [hurt, out, up] = x
      .roster(l, l.user, "minors")
      .filter((p) => p.position !== "G" && x.available(l, p));
  const run = async (game, more) => {
    const setup = x.affiliateSetup(l, game);
    x.recordFarm(l, game, { ...(await x.quickEngine.result(setup)), ...more }, setup);
  };
  await run(g, {
    injuries: [{ player: hurt.id, description: "Broken hand", days: 30 }],
    suspensions: [{ player: out.id, reason: "Boarding", games: 1 }],
  });
  assert.ok(hurt.injury.days >= 1 && hurt.injury.until > l.date);
  assert.ok(l.news.some((n) => n.playerId === hurt.id && /is hurt/.test(n.title)));
  assert.equal(out.suspension.games, 1);
  assert.throws(() => x.callUp(l, hurt.id), /hurt/);
  assert.ok(!x.affiliateSetup(l, next).teams.some((t) => t.players.some((p) => p.id === hurt.id)));
  // An NHL game does not count for somebody in the AHL.
  const nhl = l.schedule.find((y) => [y.home, y.away].includes(l.user)),
    setup = x.setupFor(l, nhl);
  x.recordGame(l, nhl, await x.quickEngine.result(setup), setup);
  assert.equal(out.suspension.games, 1);
  await run(next, { injuries: [], suspensions: [] });
  assert.equal(out.suspension, null);
  assert.ok(up);
  const off = small(x, { injuries: false }),
    first = mine(off)[0],
    s = x.affiliateSetup(off, first);
  assert.equal(s.rules.injuries, false);
});

test("an affiliate without players dresses tryouts, who leave no trace in the statistics", async () => {
  const x = await load(),
    l = small(x);
  for (const p of x.roster(l, l.user, "minors"))
    Object.assign(p, { status: "free", clubId: null, contract: null });
  const setup = x.affiliateSetup(l, mine(l)[0]),
    team = setup.teams.find((t) => t.clubId === l.user);
  assert.equal(team.players.length, 20);
  assert.ok(team.players.every((p) => x.isTryout(p.id)));
  const kept = [];
  const { league } = await x.advance(l, x.quickEngine, "month", undefined, undefined, (_, g) =>
    kept.push(g.id),
  );
  const past = league.affiliate.schedule.filter((g) => g.date < league.date);
  assert.ok(past.length > 0 && past.every((g) => g.result));
  assert.ok(Object.keys(league.affiliate.stats).every((id) => league.players[id]));
  // The user's AHL games are recorded as well as the NHL ones.
  assert.ok(
    mine(league)
      .filter((g) => g.result)
      .every((g) => kept.includes(g.id)),
  );
  const v = x.viewOf(league);
  for (const g of mine(league))
    for (const goal of g.result?.goals ?? []) assert.ok(v.players[goal.player]);
});

test("ten AHL games with a recall and a reassignment keep both statistics apart", async () => {
  const x = await load();
  let l = small(x);
  const played = (y) => mine(y).filter((g) => g.result).length;
  const step = async () => (l = (await x.advance(l, x.quickEngine, "farm")).league);
  for (let i = 0; i < 400 && played(l) < 5; i++)
    l = (await x.advance(x.affiliateToday(l) ? l : await step(), x.quickEngine, "day")).league;
  const p = x
    .roster(l, l.user, "minors")
    .find(
      (q) =>
        q.position !== "G" &&
        l.affiliate.stats[q.id]?.gp &&
        x.available(l, q) &&
        !x.needsWaivers(l, q),
    );
  const gp = l.affiliate.stats[p.id].gp;
  // Make room, bring the player up, and send the player down again.
  const spare = x.roster(l, l.user).find((q) => q.position !== "G" && x.healthy(l, q));
  Object.assign(l.players[spare.id], { status: "minors" });
  l = x.callUp(l, p.id);
  assert.ok(!x.roster(x.viewOf(l), l.user).some((q) => q.id === p.id));
  const lines = x.autoLines(x.roster(l, l.user).filter((q) => x.available(l, q)));
  const unit = p.position.endsWith("D") ? lines.defence : lines.forwards;
  if (!unit.flat().includes(p.id)) {
    const out = unit.at(-1)[0];
    l = x.setLines(l, JSON.parse(JSON.stringify(lines, (_, v) => (v === out ? p.id : v))));
  }
  const from = played(l);
  while (played(l) < from + 2) l = (await x.advance(l, x.quickEngine, "day")).league;
  assert.equal(l.affiliate.stats[p.id].gp, gp);
  const first = copy(l.affiliate.stats[p.id].stints);
  assert.equal(first[0][3], gp);
  l = x.sendDown(l, p.id);
  assert.equal(l.players[p.id].status, "minors");
  while (played(l) < from + 5) l = (await x.advance(l, x.quickEngine, "day")).league;
  assert.ok(played(l) >= 10);
  assert.ok(l.affiliate.stats[p.id].gp > gp);
  const stints = l.affiliate.stats[p.id].stints;
  assert.equal(
    stints.reduce((n, r) => n + r[3], 0),
    l.affiliate.stats[p.id].gp,
  );
  assert.ok(l.stats[p.id]?.gp);
  assert.equal(stints.length, 2);
  assert.deepEqual(stints[0], first[0]);
  assert.ok(stints[1][1] > l.stats[p.id].stints[0][2]);
  assert.ok(x.checkLeague(copy(l)));
});

test("the AHL season ends with playoffs and a champion, and files both kinds of statistics", async () => {
  const x = await load();
  let l = small(x);
  for (let i = 0; i < 400 && !l.affiliate.past.length; i++)
    l = (await x.advance(x.assistantRoster(l), x.quickEngine, "week")).league;
  const [over] = l.affiliate.past;
  assert.equal(over.year, l.season);
  assert.equal(over.standings.length, 8);
  assert.ok(l.affiliate.series.every((s) => s.winner && s.id.startsWith("a-")));
  assert.ok(l.affiliate.series.every((s) => Math.max(...s.wins) === 3));
  assert.ok(l.news.some((n) => /win the AHL$/.test(n.title)));
  assert.ok(Object.keys(l.affiliate.playoffStats).length > 0);
  assert.ok(x.checkLeague(copy(l)));
  const season = l.season;
  for (let i = 0; i < 60 && l.season === season; i++) {
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    l = (await x.advance(x.assistantRoster(l), x.quickEngine, "week")).league;
  }
  assert.equal(l.affiliate.series.length, 0);
  assert.equal(l.affiliate.past[0].champion, over.champion);
  const farm = Object.values(l.players).flatMap((p) => p.minors ?? []);
  assert.ok(farm.some((s) => s.playoffs) && farm.some((s) => !s.playoffs));
  const gone = structuredClone(
    Object.values(l.players).find((p) => p.minors?.some((s) => s.playoffs)),
  );
  gone.status = "retired";
  delete gone.totals;
  x.keepTotals(gone);
  assert.ok(gone.totals.affiliatePlayoffs.gp > 0);
});

test("AHL history keeps each season's regular leaders apart from NHL and playoff scoring", async () => {
  const x = await load();
  let l = small(x);
  const expected = [];
  for (let year = 0; year < 2; year++) {
    const season = l.season;
    for (let week = 0; week < 70 && l.season === season; week++) {
      if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
      l = (await x.advance(x.assistantRoster(l), x.quickEngine, "week")).league;
      if (l.affiliate.past.length > expected.length) {
        const leaders = Object.entries(l.affiliate.stats)
          .sort(([, a], [, b]) => b.g + b.a - (a.g + a.a) || b.g - a.g)
          .slice(0, 10)
          .map(([id, { clubId, g, a }]) => ({ id, name: l.players[id].name, clubId, g, a }));
        assert.equal(leaders.length, 10);
        assert.deepEqual(l.affiliate.past[0].leaders, leaders);
        expected.unshift(leaders);
      }
    }
    assert.equal(l.season, season + 1);
    assert.equal(expected.length, year + 1);
    l = x.checkLeague(copy(l));
    assert.deepEqual(
      l.affiliate.past.map((s) => s.leaders),
      expected,
    );
    assert.notDeepEqual(l.history[0].leaders, expected[0]);
  }
  delete l.affiliate.past[1].leaders;
  assert.equal(x.checkLeague(copy(l)).affiliate.past[1].leaders, undefined);
});

test("first-line AHL minutes teach more than a fourth line there or in the NHL", async () => {
  const x = await load(),
    l = small(x),
    p = x.roster(l, l.user, "minors").find((q) => ["C", "LW", "RW"].includes(q.position));
  const at = (minutes, gp = 40) => {
    l.affiliate.stats[p.id] = { ...x.blank(l.season, false, l.user), gp, toi: gp * minutes * 60 };
    return x.farmTeaches(l, p);
  };
  assert.ok(at(19) > x.affiliateTeaches);
  assert.ok(at(9) < x.affiliateTeaches);
  assert.ok(at(19) > x.minutesTeach(p, 9));
  assert.ok(at(19) < x.minutesTeach(p, 19), "the same role teaches more in the NHL");
  assert.equal(at(19, 3), x.affiliateTeaches);
});

test("a career from before opens with its AHL results and lines, and damage is refused", async () => {
  const x = await load(),
    l = small(x),
    lines = x.repairLines(x.viewOf(l), x.clubOf(x.viewOf(l), l.user)).lines;
  const old = copy(l);
  old.schema = 14;
  const [first, ...rest] = old.affiliate.schedule;
  old.affiliate = {
    lines,
    schedule: [{ ...first, score: [3, 2], finish: "OT" }, ...rest],
    stats: {},
  };
  const incomplete = copy(old);
  delete incomplete.affiliate.schedule[0].finish;
  assert.throws(() => x.checkLeague(incomplete), /AHL season is damaged/);
  const n = x.checkLeague(copy(old));
  assert.equal(n.schema, 18);
  assert.deepEqual(n.affiliate.benches[l.user].lines, copy(lines));
  assert.deepEqual(n.affiliate.schedule[0].result.score, [3, 2]);
  assert.equal(n.affiliate.schedule[0].score, undefined);
  assert.equal(x.affiliateTable(n)[0].pts, 2);
  assert.deepEqual(x.checkLeague(copy(n)), copy(n), "opening it again changes nothing");
  const bad = (change) => {
    const b = copy(n);
    change(b.affiliate);
    assert.throws(() => x.checkLeague(b), /AHL season is damaged/);
  };
  bad((a) => (a.benches[l.user].lines.goalies = ["one"]));
  bad((a) => (a.benches.nobody = {}));
  bad((a) => (a.schedule[0].result.score = ["3", 2]));
  bad((a) => (a.schedule[1].home = "nobody"));
  bad((a) => a.schedule.push(a.schedule[0]));
  bad((a) => delete a.schedule[0].result.shots);
  bad((a) => a.schedule[0].result.goals.push({ player: "p" }));
  bad((a) => delete a.series);
  bad((a) => (a.past = [{ year: 2026, champion: "nobody" }]));
  bad((a) => (a.benches[l.user].iceTime = { forwards: [100, 0, 0, 0] }));
});
