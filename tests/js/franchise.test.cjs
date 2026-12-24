const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () => {
  const names = [
    "core",
    "create",
    "lines",
    "market",
    "records",
    "scouting",
    "season",
    "importer",
    "storage",
  ];
  const all = await Promise.all(names.map((n) => import(f + n + ".mts")));
  return Object.assign({}, ...all, await import("../../src/renderer/sim/engine/preview.mts"));
};
const small = (x, more = {}) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3, ...more });

test("a new league is legal and the same seed gives the same league", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 8 });
  assert.deepEqual(x.createLeague({ ...x.defaultConfig(), seed: 8 }).players, l.players);
  assert.equal(l.schedule.length, 1312);
  const busy = new Set();
  for (const g of l.schedule)
    for (const id of [g.home, g.away]) {
      assert.ok(!busy.has(g.date + id), "two games in a day");
      busy.add(g.date + id);
    }
  for (const c of l.clubs) {
    const own = l.schedule.filter((g) => [g.home, g.away].includes(c.id));
    assert.equal(own.length, 82);
    assert.equal(own.filter((g) => g.home === c.id).length, 41);
    const cap = x.payroll(l, c.id);
    assert.ok(cap.space >= 0 && cap.used >= l.config.floor && cap.count <= l.config.roster, c.id);
    assert.ok(x.repairLines(l, c).lines);
  }
  assert.ok(x.checkConfig({ ...l.config, clubs: 7 }).length);
});

test("contracts: a fair offer is taken, a poor one is not, and the cap holds", async () => {
  const x = await load(),
    l = small(x);
  const free = Object.values(l.players)
    .filter((p) => p.status === "free")
    .sort((a, b) => x.overall(a) - x.overall(b))[0];
  const ask = x.asks(l, free, l.user);
  assert.throws(
    () => x.offerContract(l, free.id, { salary: ask.salary, years: 1, noTrade: false }),
    /roster is full/,
  );
  const own = x.roster(l, l.user).find((p) => p.contract.years > 1);
  const room = x.sendDown(l, own.id);
  assert.notEqual(room, l, "changes return a copy");
  assert.equal(l.players[own.id].status, "club");
  const fresh = small(x);
  for (const p of x.roster(fresh, fresh.user).slice(-3)) fresh.players[p.id].status = "minors";
  const star = Object.values(l.players)
    .filter((p) => p.status === "free")
    .sort((a, b) => x.overall(b) - x.overall(a))[0];
  const poor = x.offerContract(fresh, star.id, {
    salary: l.config.minimum,
    years: 8,
    noTrade: false,
  });
  assert.notEqual(poor.reply.answer, "accept");
  assert.equal(poor.league.players[star.id].status, "free");
  const done = x.offerContract(fresh, free.id, {
    salary: Math.round(ask.salary * 1.4),
    years: ask.years,
    noTrade: false,
  });
  assert.equal(done.reply.answer, "accept");
  assert.equal(done.league.players[free.id].clubId, l.user);
  const before = x.payroll(l, l.user);
  const cut = x.buyout(l, own.id);
  assert.equal(cut.players[own.id].status, "free");
  assert.equal(x.payroll(cut, l.user).dead, x.buyoutCost(own).amount);
  assert.ok(x.payroll(cut, l.user).used < before.used);
});

test("trades: value is judged, rules are kept, and pieces change clubs", async () => {
  const x = await load(),
    l = small(x);
  const foe = l.clubs.find((c) => c.id !== l.user).id;
  const by = (id) =>
    x
      .roster(l, id)
      .filter((p) => !p.contract.noTrade && p.position !== "G")
      .sort((a, b) => x.overall(b) - x.overall(a));
  const deal = (a, b) => ({
    id: "t",
    date: l.date,
    clubs: [l.user, foe],
    players: [a, b],
    picks: [[], []],
  });
  const steal = deal([by(l.user).at(-1).id], [by(foe)[0].id]);
  assert.equal(x.judge(l, steal).ok, false);
  assert.throws(() => x.trade(l, steal));
  const gift = deal([by(l.user)[3].id], [by(foe).at(-1).id]);
  const v = x.judge(l, gift);
  assert.ok(v.ok, v.text + v.problems);
  const n = x.trade(l, gift);
  assert.equal(n.players[gift.players[0][0]].clubId, foe);
  assert.equal(n.players[gift.players[1][0]].clubId, l.user);
  const goalie = x.roster(l, l.user).find((p) => p.position === "G" && !p.contract.noTrade);
  if (goalie)
    assert.match(x.judge(l, deal([goalie.id], [by(foe).at(-1).id])).problems.join(), /two goalies/);
  assert.equal(n.moves[0].kind.toLowerCase().includes("trade"), true);
});

test("prospects show ranges only, and scouting narrows them", async () => {
  const x = await load(),
    l = small(x);
  const p = x.prospects(l)[0];
  const wide = x.report(l, p);
  assert.ok(wide.ceiling[1] > wide.ceiling[0]);
  let n = x.shortlist(l, p.id);
  for (const s of l.staff.filter((q) => q.clubId === l.user && q.role === "Scout"))
    n = x.assignScout(n, s.id, "Shortlist");
  for (let i = 0; i < 200; i++) x.scoutDay(n);
  const near = x.report(n, n.players[p.id]);
  assert.ok(
    near.known > wide.known &&
      near.ceiling[1] - near.ceiling[0] < wide.ceiling[1] - wide.ceiling[0],
  );
});

test(
  "a full season: games, playoffs, draft, market and camp, then a save round trip",
  { timeout: 60000 },
  async () => {
    const x = await load();
    let l = small(x);
    const kept = [];
    for (let i = 0; i < 60 && l.season === l.config.startYear; i++) {
      l = (
        await x.advance(l, x.previewEngine, "month", undefined, undefined, (_, g) =>
          kept.push(g.id),
        )
      ).league;
      if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
      else if (x.blocker(l)) l = x.assistantRoster(l);
    }
    assert.equal(l.season, l.config.startYear + 1);
    const h = l.history[0];
    assert.ok(h.champion && h.awards.length && h.standings.length === 8);
    assert.equal(
      h.standings.reduce((n, r) => n + r.gp, 0),
      8 * 28,
    );
    assert.equal(
      h.standings.reduce((n, r) => n + r.gf - r.ga, 0),
      0,
    );
    assert.ok(kept.length >= 28);
    for (const c of l.clubs) {
      const cap = x.payroll(l, c.id);
      if (c.id !== l.user) assert.ok(cap.count <= l.config.roster && cap.space >= 0, c.id);
    }
    const file = JSON.stringify(l);
    assert.equal(JSON.stringify(x.checkLeague(JSON.parse(file))), file);
    assert.throws(() => x.checkLeague({ hello: 1 }));
  },
);

test("a day's games give the same league whether they finish in order or not", async () => {
  const x = await load();
  const shuffled = {
    ...x.previewEngine,
    result: async (s, log) => (
      await new Promise((r) => setTimeout(r, (s.seed % 5) * 2)),
      x.previewEngine.result(s, log)
    ),
  };
  const a = await x.advance(small(x), x.previewEngine, "week"),
    b = await x.advance(small(x), shuffled, "week");
  assert.deepEqual(a.league, b.league);
});

test("roster files: export and import again, and bad files say why", async () => {
  const x = await load(),
    l = small(x);
  const back = x.readRosterFile(JSON.stringify(x.rosterFileFrom(l)), "a.json");
  assert.deepEqual(back.errors, []);
  const n = x.leagueFromFile(l.config, back, back.file.clubs[1].short, "ok");
  assert.equal(n.clubs.length, 8);
  assert.equal(x.roster(n, n.user).length, x.roster(l, l.clubs[1].id).length);
  assert.throws(() => x.readRosterFile("not json", "a.json"));
  assert.deepEqual(x.parseCsv('a,"b, ""c"""\r\n1,2\n'), [
    ["a", 'b, "c"'],
    ["1", "2"],
  ]);
  const csv = x.readRosterFile(x.csvColumns.join(",") + "\nSomebody,NOR,XX\n", "a.csv");
  assert.ok(csv.errors.length);
});
