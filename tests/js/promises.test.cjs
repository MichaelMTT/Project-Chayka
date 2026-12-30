const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all([
      ...[
        "core",
        "create",
        "season",
        "negotiate",
        "storage",
        "wants",
        "agenda",
        "morale",
        "lines",
        "goalies",
        "iceTime",
        "promises",
        "market",
      ].map((n) => import(f + n + ".mts")),
      import("../../scripts/quick.mjs"),
    ])),
  );
const league = (x, more = {}) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5, ...more });
const mine = (x, l) => x.roster(l, l.user);
/** Plays until the date or the phase, with lines the user chose */
async function play(x, l, done) {
  for (let i = 0; i < 300 && !done(l); i++) {
    l.affiliate.schedule = [];
    l = (await x.advance(l, x.quickEngine, "day")).league;
    if (x.blocker(l)) l = x.assistantRoster(l);
  }
  return l;
}

test("a promise lowers the price only for a player who wants it, and less after a broken one", async () => {
  const x = await load(),
    l = league(x);
  const all = Object.values(l.players).filter((p) => p.contract && !p.contract.entry);
  const has = (p, w) => x.wantsOf(l, p).some((q) => q.want === w);
  for (const p of all.filter((q) => q.clubId === l.user)) {
    const { ask, demand } = x.talksWith(l, p);
    for (const promise of x.promiseKinds(p)) {
      const wanted = has(p, promise === "playoffs" ? "winning" : "role");
      const pay = x.salaryFor(ask, 1, ask.years, undefined, false, promise),
        plain = x.salaryFor(ask, 1, ask.years, undefined, false);
      assert.ok(wanted ? pay <= plain : pay === plain, `${promise} for ${p.name}`);
      const gap = (o) => x.talksWith(l, p, { ...demand, ...o }).gap;
      assert.equal(gap({ promise }) < gap({}) - 1e-9, wanted);
    }
  }
  const p = mine(x, l).find((q) => has(q, "role") && q.position !== "G");
  const full = x.promiseWorth(l, p, l.user).line;
  mine(x, l).find((q) => q !== p).letDown = { clubId: l.user, season: l.season };
  assert.ok(Math.abs(x.promiseWorth(l, p, l.user).line - full / 2) < 1e-9);
  // Other clubs' prices do not have promises in them at all.
  assert.equal(x.asks(l, p, l.clubs.find((c) => c.id !== l.user).id).lean.promises, undefined);
});

test("a goalie is not promised a line, and an entry-level contract has no promise", async () => {
  const x = await load(),
    l = league(x);
  const goalie = mine(x, l).find((p) => p.position === "G");
  goalie.contract = { salary: 1e6, years: 1, entry: false };
  assert.throws(
    () => x.offerContract(l, goalie.id, { salary: 5e6, years: 2, promise: "line" }),
    /cannot be promised/,
  );
});

test("the game keeps count by itself: a kept promise pays off and a broken one costs", async () => {
  const x = await load();
  let l = league(x);
  l = await play(x, l, (n) => n.phase === "Regular season");
  const club = l.clubs.find((c) => c.id === l.user);
  club.lines = x.repairLines(l, club).lines;
  const { forwards, powerPlay } = club.lines;
  const on = forwards[0][0],
    off = forwards[3].find((id) => !powerPlay.flat().includes(id));
  l.config.injuries = false;
  for (const id of [on, off]) {
    l.players[id].contract = { salary: 1e6, years: 3, entry: false };
    x.makePromise(l, l.players[id], "line");
  }
  assert.equal(l.players[off].promise.season, l.season);
  l = await play(x, l, (n) => n.news.some((m) => /reminds you of a promise/.test(m.title)));
  const vow = l.players[off].promise;
  assert.ok(vow.warned, "the player on line 4 says something first");
  assert.equal(l.players[on].promise.warned, undefined);
  assert.ok(x.moraleReasons(l, l.players[off]).some((r) => /you promised/.test(r.label)));
  assert.ok(x.agenda(l).some((e) => e.short === "Promise" && e.date === x.lastDay(vow)));
  assert.ok(x.checkLeague(JSON.parse(JSON.stringify(l))));
  const { morale } = l.players[off],
    price = x.asks(l, l.players[off], l.user).salary;
  l = await play(x, l, (n) => n.phase !== "Regular season");
  const p = l.players[off];
  assert.equal(p.promise, undefined);
  assert.deepEqual(p.letDown, { clubId: l.user, season: l.season });
  assert.ok(p.morale < morale, `${p.morale} after ${morale}`);
  assert.ok(x.moraleReasons(l, p).some((r) => r.label === "The club broke a promise"));
  const parts = x.asks(l, p, l.user).parts;
  assert.ok(parts.some((q) => q.label === "You broke a promise" && q.by === 0.1));
  assert.ok(price > 0);
  assert.equal(l.players[on].promise, undefined);
  assert.equal(l.players[on].letDown, undefined);
  assert.ok(l.news.some((m) => m.playerId === on && /You kept your promise/.test(m.title)));
});

test("putting it right after the warning saves the promise", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Regular season";
  const p = mine(x, l).find((q) => q.position === "C");
  x.makePromise(l, p, "powerPlay");
  p.promise.log = Array(8).fill(0);
  x.judgePromises(l);
  assert.equal(p.promise.warned, l.date);
  assert.equal(p.promise.log.length, 0);
  l.date = x.addDays(l.date, 30);
  p.promise.log = [1, 1, 1, 1, 0];
  x.judgePromises(l);
  assert.equal(p.promise.warned, undefined);
  // Without that, it is broken, but not before the days are over.
  p.promise.warned = l.date;
  p.promise.log = [0, 0, 0, 0, 1];
  x.judgePromises(l);
  assert.ok(p.promise);
  l.date = x.addDays(l.date, 21);
  x.judgePromises(l);
  assert.equal(p.promise, undefined);
  assert.ok(x.letDown(l, p, l.user));
  l.season += 2;
  assert.ok(!x.letDown(l, p, l.user), "forgotten after next season");
});

test("after a warning only the latest five games count, and the message says until when", async () => {
  const x = await load();
  for (const [kind, poor, good] of [
    ["line", 0, 1],
    ["minutes", 15, 21.5],
  ]) {
    const l = league(x);
    l.phase = "Regular season";
    const p = mine(x, l).find((q) => q.position === "LD" || q.position === "RD");
    x.makePromise(l, p, kind);
    p.promise.log = Array(8).fill(poor);
    x.judgePromises(l);
    const body = l.news.find((m) => /reminds you/.test(m.title)).body;
    assert.ok(body.includes(x.shortDate(x.lastDay(p.promise))), body);
    assert.deepEqual(x.promisesNow(l), [p]);
    // Four more poor games, and then it is put right.
    p.promise.log = [...Array(4).fill(poor), ...Array(5).fill(good)];
    l.date = x.addDays(l.date, 21);
    x.judgePromises(l);
    assert.equal(p.letDown, undefined, kind);
    assert.equal(p.promise.warned, undefined);
    assert.equal(p.promise.log.length, 5, "the poor games are settled");
    // At the end of the season it is the same.
    p.promise.warned = l.date;
    p.promise.log = [...Array(5).fill(poor), ...Array(5).fill(good)];
    x.settlePromises(l);
    assert.equal(p.letDown, undefined, kind);
  }
});

test("best lines keep every promise with few changes, and nothing changes without one", async () => {
  const x = await load();
  for (const seed of [5, 6, 7]) {
    const l = league(x, { seed });
    l.phase = "Regular season";
    const club = l.clubs.find((c) => c.id === l.user);
    const plain = x.bestLines(l, club),
      own = (id) => l.players[id];
    const ready = mine(x, l).filter((p) => x.available(l, p));
    assert.deepEqual(plain, x.autoLines(ready));
    const units = [...plain.powerPlay, ...plain.penaltyKill].flat();
    const vows = [
      [plain.forwards[3][0], "line"],
      [plain.forwards[3][2], "minutes"],
      [plain.defence[2][0], "line"],
      [plain.defence[1][1], "minutes"],
      [plain.forwards[2].find((id) => !plain.powerPlay.flat().includes(id)), "powerPlay"],
      [plain.defence.flat().find((id) => !units.includes(id)), "penaltyKill"],
    ].filter(([id], i, all) => id && all.findIndex((v) => v[0] === id) === i);
    // One at a time, and then all of them together.
    for (const some of [...vows.map((v) => [v]), vows]) {
      const n = structuredClone(l);
      for (const [id, kind] of some) x.makePromise(n, n.players[id], kind);
      const c = n.clubs.find((q) => q.id === n.user);
      const lines = x.bestLines(n, c);
      assert.deepEqual(x.lineProblems(n, n.user, lines), []);
      const rows = x.iceRows(n, c, lines);
      for (const [id, kind] of some) {
        const back = own(id).position.endsWith("D");
        const kept = {
          line: () =>
            (back ? lines.defence.slice(0, 1) : lines.forwards.slice(0, 2)).flat().includes(id),
          minutes: () => rows.find((r) => r.p.id === id).target >= (back ? 21 : 17),
          powerPlay: () => lines.powerPlay.flat().includes(id),
          penaltyKill: () => lines.penaltyKill.flat().includes(id),
        }[kind]();
        assert.ok(kept, `seed ${seed}, ${kind} of ${own(id).position}, ${some.length} promises`);
      }
      if (some.length === 1 && some[0][1] === "line") {
        const moved = [...lines.forwards.flat(), ...lines.defence.flat()].filter(
          (id, i) => id !== [...plain.forwards.flat(), ...plain.defence.flat()][i],
        );
        assert.ok(moved.length >= 2 && moved.length <= 4, `${moved.length} moved`);
        // Whoever makes room drops one line, unless the ones below are better.
        const key = own(some[0][0]).position.endsWith("D") ? "defence" : "forwards";
        const row = (all, id) => all[key].findIndex((u) => u.includes(id));
        for (const id of moved)
          if (id !== some[0][0] && row(lines, id) > row(plain, id) + 1)
            for (let k = row(plain, id) + 1; k < row(lines, id); k++) {
              const i = lines[key][row(lines, id)].indexOf(id),
                slot = x.slots[key][i];
              assert.ok(x.fit(own(lines[key][k][i]), slot) >= x.fit(own(id), slot));
            }
      }
    }
  }
});

test("a scratched player with a promise dresses, and lines the user saved stay as they are", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Regular season";
  const club = l.clubs.find((c) => c.id === l.user);
  const plain = x.bestLines(l, club);
  const dressed = [...plain.forwards.flat(), ...plain.defence.flat()];
  const extra = mine(x, l).find((p) => p.position !== "G" && !dressed.includes(p.id));
  x.makePromise(l, extra, extra.position.endsWith("D") ? "penaltyKill" : "powerPlay");
  const lines = x.bestLines(l, club);
  assert.deepEqual(x.lineProblems(l, l.user, lines), []);
  assert.ok([...lines.powerPlay, ...lines.penaltyKill].flat().includes(extra.id));
  club.lines = structuredClone(plain);
  assert.deepEqual(x.repairLines(l, club).lines, plain);
  // An open spot on the first line goes to the player it was promised to, not to the best one.
  const free = l.players[club.lines.forwards[3][0]];
  club.lines.forwards[3][0] = null;
  club.lines.forwards[0][0] = null;
  club.lines.powerPlay = club.lines.powerPlay.map((u) => u.map((id) => id));
  x.makePromise(l, free, "line");
  assert.equal(x.repairLines(l, club).lines.forwards[0][0], free.id);
});

test("a backup who was promised half of the starts gets them from the assistant", async () => {
  const x = await load();
  let l = league(x);
  l = await play(x, l, (n) => n.phase === "Regular season");
  l.config.injuries = false;
  const club = () => l.clubs.find((c) => c.id === l.user);
  club().lines = x.bestLines(l, club());
  const [first, second] = club().lines.goalies;
  l.players[second].contract = { salary: 1e6, years: 3, entry: false };
  x.makePromise(l, l.players[second], "starts");
  l = await play(x, l, (n) => n.phase !== "Regular season");
  assert.ok(!l.news.some((m) => m.playerId === second && /reminds you/.test(m.title)));
  assert.ok(l.news.some((m) => m.playerId === second && /You kept your promise/.test(m.title)));
  const starts = l.schedule
    .filter((g) => g.result && !g.series && [g.home, g.away].includes(l.user))
    .map((g) => g.result.goalies[g.home === l.user ? 0 : 1]);
  const n = starts.filter((id) => id === first).length;
  assert.ok(n >= starts.length * 0.4 && n <= starts.length * 0.55, `${n} of ${starts.length}`);
});

test("games missed through injury do not count, and minutes and starts are read from the game", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Regular season";
  const club = l.clubs.find((c) => c.id === l.user);
  club.lines = x.repairLines(l, club).lines;
  const [first, second] = club.lines.goalies.map((id) => l.players[id]);
  const wing = l.players[club.lines.forwards[0][0]];
  x.makePromise(l, first, "starts");
  x.makePromise(l, second, "starts");
  x.makePromise(l, wing, "minutes");
  const g = { home: l.user, away: "x" };
  x.watchPromises(l, g, { [wing.id]: { toi: 1080 } });
  wing.injury = { description: "Knee", until: "2099-01-01" };
  x.watchPromises(l, g, {});
  x.watchPromises(l, { ...g, series: "s" }, {});
  delete wing.injury;
  x.watchPromises(l, g, { [wing.id]: { toi: 420 } }, undefined, new Set([wing.id]));
  assert.deepEqual(wing.promise.log, [18]);
  assert.deepEqual(first.promise.log, [1, 1, 1]);
  assert.deepEqual(second.promise.log, [0, 0, 0]);
});

test("a playoff promise is settled by the table, and an extension's promise waits for its deal", async () => {
  const x = await load();
  for (const inside of [true, false]) {
    const l = league(x);
    const p = mine(x, l)[0];
    x.makePromise(l, p, "playoffs");
    l.series = inside ? [{ clubs: [l.user, "x"] }] : [];
    x.settlePromises(l);
    assert.equal(p.promise, undefined);
    assert.equal(!!p.letDown, !inside);
  }
  let l = league(x);
  const p = mine(x, l).find((q) => q.position !== "G" && x.quality(q) >= 78);
  p.contract = { salary: 3e6, years: 1, entry: false };
  const { demand } = x.talksWith(l, p);
  l = x.offerContract(l, p.id, { ...demand, promise: "line" }).league;
  assert.equal(l.players[p.id].contract.next.promise, "line");
  assert.equal(l.players[p.id].promise, undefined);
  l = x.assistantRoster(l);
  for (let i = 0; i < 40 && l.phase !== "Free agency"; i++) {
    l.affiliate.schedule = [];
    l = (await x.advance(l, x.quickEngine, "month")).league;
    if (l.draft) l = (await import(f + "scouting.mts")).runDraft(l, true);
    else if (x.blocker(l)) l = x.assistantRoster(l);
  }
  const q = l.players[p.id];
  assert.equal(q.promise.kind, "line");
  assert.equal(q.promise.season, l.season + 1);
  assert.equal(q.contract.promise, undefined);
  // A new club starts with a clean slate.
  x.newStart(q);
  assert.equal(q.promise, undefined);
});

test("a damaged promise does not open", async () => {
  const x = await load(),
    l = league(x);
  mine(x, l)[0].promise = { kind: "captain", clubId: l.user, season: 1, log: [] };
  assert.throws(() => x.checkLeague(JSON.parse(JSON.stringify(l))), /promise to a player/);
});

test("#153 a negotiated role survives demotion, recall and the last weekly review", async () => {
  const x = await load();
  let l = league(x, { injuries: false });
  const id = "p12";
  const remaining = (n) =>
    n.schedule.filter((g) => !g.result && [g.home, g.away].includes(n.user)).length;
  l = await play(x, l, (n) => remaining(n) === 14);
  const club = () => l.clubs.find((c) => c.id === l.user);
  const player = () => l.players[id];
  const reload = () => {
    l = JSON.parse(JSON.stringify(l));
    x.checkLeague(l);
  };
  // Make this waiver-exempt fourth-line winger available for an immediate deal.
  const lines = x.repairLines(l, club()).lines;
  assert.equal(lines.forwards[3][2], id);
  Object.assign(player(), { status: "free", clubId: null, contract: null });
  const { demand } = x.talksWith(l, player());
  l = x.offerContract(l, id, { ...demand, promise: "line" }).league;
  assert.equal(player().promise.kind, "line");
  const promoted = structuredClone(lines);
  const rows = promoted.forwards;
  [rows[0][2], rows[3][2]] = [rows[3][2], rows[0][2]];
  club().lines = structuredClone(promoted);
  l = await play(x, l, (n) => remaining(n) === 13);
  club().lines = lines;
  l = await play(x, l, (n) => remaining(n) === 11);
  assert.deepEqual(player().promise.log, [1, 0, 0]);
  l = x.sendDown(l, id);
  assert.equal(player().status, "minors");
  l = await play(x, l, (n) => !!n.players[id].promise?.warned || n.phase !== "Regular season");
  assert.equal(remaining(l), 6);
  assert.ok(player().promise.warned);
  l = x.callUp(l, id);
  reload();
  const warned = l;
  for (const kept of [true, false]) {
    l = structuredClone(warned);
    club().lines = structuredClone(kept ? promoted : lines);
    l = await play(x, l, (n) => remaining(n) === 1 && new Date(n.date).getUTCDay() === 1);
    reload();
    if (kept) {
      assert.equal(player().promise.warned, undefined);
      assert.deepEqual(player().promise.log, [1, 1, 1, 1, 1]);
    }
    l = await play(x, l, (n) => n.phase !== "Regular season");
    assert.equal(l.phase, "Playoffs");
    assert.equal(player().promise, undefined);
    assert.equal(!!player().letDown, !kept);
    const morale = player().morale;
    x.judgePromises(l);
    x.settlePromises(l);
    assert.equal(player().morale, morale);
    assert.deepEqual(
      l.agents
        .filter((a) => a.playerId === id && ["kept", "broken"].includes(a.kind))
        .map((a) => a.kind),
      [kept ? "kept" : "broken"],
    );
    assert.equal(l.news.filter((m) => m.playerId === id && /reminds you/.test(m.title)).length, 1);
  }
});

test("#153 season settlement uses five eligible games only after a warning", async () => {
  const x = await load();
  for (const extra of [0, 1, 2, 3]) {
    const l = league(x);
    const club = l.clubs.find((c) => c.id === l.user);
    club.lines = x.repairLines(l, club).lines;
    const p = l.players[club.lines.forwards[0][0]];
    const game = l.schedule.find((g) => [g.home, g.away].includes(l.user));
    const minutes = (n) => x.watchPromises(l, game, { [p.id]: { toi: n * 60 } });
    x.makePromise(l, p, "minutes");
    for (let i = 0; i < 8; i++) minutes(12);
    x.judgePromises(l);
    p.injury = { description: "Knee", until: x.addDays(l.date, 10) };
    minutes(0);
    delete p.injury;
    p.suspension = { games: 1 };
    minutes(0);
    delete p.suspension;
    assert.deepEqual(p.promise.log, []);
    for (let i = 0; i < 5; i++) minutes(17);
    const direct = structuredClone(l);
    x.judgePromises(l);
    const late = l.players[club.lines.forwards[1][0]];
    x.makePromise(l, late, "line");
    late.promise.log = Array(5).fill(1);
    for (let i = 0; i < extra; i++) {
      minutes(17);
      x.watchPromises(direct, game, { [p.id]: { toi: 1020 } });
    }
    if (extra === 3) assert.equal(p.promise.recovered, undefined);
    for (const n of [direct, l]) {
      const q = n.players[p.id];
      q.morale = 60;
      x.settlePromises(n);
      assert.equal(q.promise, undefined);
      assert.equal(q.morale, 66);
    }
    if (extra < 3) assert.equal(late.promise.season, l.season + 1);
    else assert.equal(late.promise, undefined);
  }
});
