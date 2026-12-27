// The recap after a simulation, and answering from the inbox.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "agenda",
        "core",
        "create",
        "lines",
        "market",
        "recap",
        "records",
        "scouting",
        "season",
        "subjects",
      ].map((n) => import(f + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const settle = (x, l) => {
  if (l.draft && x.onClock(l)) return x.runDraft(l, true);
  return x.blocker(l) ? x.assistantRoster(l) : l;
};

test("recaps of a whole year add up to the season, and end in playoffs, summer and camp", async () => {
  const x = await load();
  let l = small(x);
  const year = l.season,
    total = { w: 0, l: 0, otl: 0, gf: 0, ga: 0, games: 0, playoffs: 0 },
    phases = new Set();
  let checked = false,
    ranked = 0,
    champions = [];
  for (let i = 0; i < 90 && l.season === year; i++) {
    const before = settle(x, l),
      copy = JSON.stringify(before);
    l = (await x.advance(before, x.quickEngine, l.phase === "Regular season" ? "month" : "week"))
      .league;
    const r = x.recapOf(before, l);
    assert.equal(JSON.stringify(before), copy, "a recap changes nothing");
    phases.add(l.phase);
    if (r.champion) champions.push(r.champion);
    total.games += r.games.length;
    total.playoffs += r.playoffs ? r.playoffs[0] + r.playoffs[1] : 0;
    if (r.regular) for (const k of ["w", "l", "otl", "gf", "ga"]) total[k] += r.regular[k];
    for (const p of [...r.best, ...r.worst]) {
      assert.equal(l.players[p.id].clubId, l.user);
      assert.ok(p.gp <= r.games.length && p.gp > 0);
      ranked++;
    }
    for (const m of r.moves) assert.ok(m.clubs.includes(l.user) && m.date >= before.date);
    for (const h of r.hurt) assert.equal(l.players[h.id].injury.until, h.until);
    if (l.phase === "Draft" && !checked) {
      checked = true;
      const row = x.standings(l).find((q) => q.clubId === l.user);
      for (const k of ["w", "l", "otl", "gf", "ga"]) assert.equal(total[k], row[k], k);
      assert.equal(total.games, 28 + total.playoffs);
    }
  }
  assert.ok(checked && ranked > 20);
  assert.equal(l.season, year + 1);
  assert.deepEqual(champions, [l.history[0].champion]);
  for (const p of ["Playoffs", "Draft", "Free agency"]) assert.ok(phases.has(p), p);
});

test("a day off gives an empty recap, and a single game no best or worst", async () => {
  const x = await load();
  let l = small(x),
    off = 0,
    one = 0;
  for (let i = 0; i < 20; i++) {
    const before = settle(x, l),
      due = x.userGame(before);
    l = (await x.advance(before, x.quickEngine, "day")).league;
    const r = x.recapOf(before, l);
    assert.deepEqual([r.best, r.worst], [[], []]);
    assert.equal(r.games[0]?.id, due?.id);
    assert.equal(r.games.length, due ? 1 : 0);
    if (due) one++;
    else {
      off++;
      assert.equal(r.regular, undefined);
      assert.equal(r.place, undefined);
      assert.deepEqual(r.goals, [0, 0]);
    }
  }
  assert.ok(off && one);
});

test("best and worst compare with players of the same rating, not with the first line", async () => {
  const x = await load(),
    before = small(x);
  const after = (await x.advance(before, x.quickEngine, "month")).league;
  const mine = Object.values(after.players).filter(
    (p) => p.clubId === after.user && after.stats[p.id]?.gp && x.group(p.position) === "W",
  );
  const top = mine.sort((a, b) => x.overall(b) - x.overall(a))[0],
    line = after.stats[top.id];
  // The best winger of the club without a point is the worst, whoever else has none.
  line.g = line.a = 0;
  assert.equal(x.recapOf(before, after).worst[0].id, top.id);
  line.g = 60;
  assert.equal(x.recapOf(before, after).best[0].id, top.id);
  assert.equal(x.recapOf(before, after).best[0].g, 60);
});

test("moves made before the simulation are not in its recap", async () => {
  const x = await load(),
    before = small(x);
  x.logMove(before, "Trade", "Made by hand", before.user);
  const after = structuredClone(before);
  assert.deepEqual(x.recapOf(before, after).moves, []);
  x.logMove(after, "Waivers", "Made meanwhile", before.user);
  x.logMove(after, "Trade", "Between others", "nobody");
  assert.deepEqual(
    x.recapOf(before, after).moves.map((m) => m.text),
    ["Made meanwhile"],
  );
  // The list is cut at 600, so its length says nothing.
  while (before.moves.length < 600) before.moves.push(before.moves[0]);
  const full = structuredClone(before);
  x.logMove(full, "Waivers", "One more", before.user);
  assert.deepEqual(
    x.recapOf(before, full).moves.map((m) => m.text),
    ["One more"],
  );
});

test("a player hurt and back in between is named, and nobody twice", async () => {
  const x = await load(),
    before = small(x);
  const [a, b, c, d] = x.roster(before, before.user).map((p) => p.id);
  before.players[a].injury = { description: "Knee", until: "2026-11-02" };
  before.players[d].injury = { description: "Knee", until: "2027-01-02" };
  const after = structuredClone(before);
  after.players[a].injury = null;
  after.players[b].injury = { description: "Hand", until: "2026-12-01" };
  for (const id of [b, c]) x.tell(after, "Injury", `${after.players[id].name} is hurt`, "", id);
  const r = x.recapOf(before, after);
  assert.deepEqual([r.hurt.map((h) => h.id), r.healthy, r.recovered], [[b], [a], [c]]);
});

test("goals by period hold overtime and the shootout", async () => {
  const x = await load();
  const game = (byPeriod, score, finish, series) => ({
    series,
    result: { byPeriod, score, finish },
  });
  assert.equal(x.periodsOf(game([], [1, 0], "REG")), null);
  assert.deepEqual(x.periodsOf(game([[1], [0]], [1, 0], "REG")), {
    names: ["1", "2", "3"],
    goals: [
      [1, 0, 0],
      [0, 0, 0],
    ],
  });
  // One engine counts the shootout goal as a fifth period, the other only in the score.
  for (const byPeriod of [
    [
      [1, 0, 1, 0],
      [0, 2, 0, 0],
    ],
    [
      [1, 0, 1, 0, 1],
      [0, 2, 0, 0, 0],
    ],
  ])
    assert.deepEqual(x.periodsOf(game(byPeriod, [3, 2], "SO")), {
      names: ["1", "2", "3", "OT", "SO"],
      goals: [
        [1, 0, 1, 0, 1],
        [0, 2, 0, 0, 0],
      ],
    });
  const long = game(
    [
      [1, 0, 0, 0, 1],
      [0, 1, 0, 0, 0],
    ],
    [2, 1],
    "OT",
    "s1",
  );
  assert.deepEqual(x.periodsOf(long).names, ["1", "2", "3", "OT", "2OT"]);
});

test("questions wait until their last day, and their message finds them", async () => {
  const x = await load(),
    l = small(x);
  const [p, q, r] = x.roster(l, l.user),
    foe = l.clubs.find((c) => c.id !== l.user).id;
  const offer = { clubs: [foe, l.user], players: [[], [p.id]], picks: [[], []] };
  l.offers = [{ ...offer, id: "a", date: "2026-11-10" }];
  l.sheets = [
    { id: "s", playerId: q.id, from: l.user, to: foe, until: "2026-11-09" },
    { id: "t", playerId: r.id, from: foe, to: l.user, until: "2026-11-09" },
  ];
  l.hearings = [
    { playerId: r.id, clubId: l.user, date: "2026-11-11", award: { salary: 1, years: 1 } },
    { playerId: p.id, clubId: l.user, date: "2026-11-11" },
  ];
  assert.deepEqual(
    x.questions(l).map((w) => [w.kind, w.until]),
    [
      ["sheet", "2026-11-08"],
      ["award", "2026-11-12"],
      ["offer", "2026-11-16"],
    ],
    "the most urgent first, and nothing that waits for somebody else",
  );
  const asks = (title, id) => x.questionOf(l, { title, playerId: id })?.kind;
  assert.equal(asks("Harbor make an offer", p.id), "offer");
  assert.equal(asks(`${p.name} is hurt`, p.id), undefined);
  assert.equal(asks(`Offer sheet for ${q.name}`, q.id), "sheet");
  assert.equal(asks(`Award for ${r.name}: $2M`, r.id), "award");
  assert.equal(asks("Trade deadline"), undefined);
});

test("league news is told apart from news about the user's club", async () => {
  const x = await load();
  const is = (kind, title) => x.aroundLeague({ kind, title });
  for (const [kind, title] of [
    ["League", "Pat Doe traded"],
    ["Trade", "Pat Doe asks HAR for a trade"],
    ["Scouting", "The world juniors begin"],
    ["Scouting", "Canada win the world juniors"],
  ])
    assert.equal(is(kind, title), true, title);
  for (const [kind, title] of [
    ["Trade", "Pat Doe asks for a trade"],
    ["Trade", "Harbor make an offer"],
    ["Injury", "Pat Doe is hurt"],
    ["Scouting", "Draft day"],
  ])
    assert.equal(is(kind, title), false, title);
});
