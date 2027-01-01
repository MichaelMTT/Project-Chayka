const test = require("node:test");
const assert = require("node:assert/strict");
async function setup(real = false) {
  const f = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "storage", "season", "scale", "salaryCap", "opening2026"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
  const teams = new Map();
  if (real)
    for (const [id, { club, ...data }] of x.opening) {
      if (!teams.has(club)) teams.set(club, { look: { short: club }, players: [], current: [] });
      teams
        .get(club)
        .current.push({ ...data, name: id, birth: id.slice(-10), number: 10, nation: "CAN" });
    }
  const l = x.createLeague(
    {
      ...x.defaultConfig(),
      seed: 26,
      ...(real ? { cap: 95000000, floor: 90000000 } : { clubs: 8, playoffClubs: 4, games: 28 }),
    },
    undefined,
    real ? [...teams.values()] : undefined,
  );
  const b = l.clubs.find((c) => c.id !== l.user);
  const d = {
    id: "paired",
    date: l.date,
    clubs: [l.user, b.id],
    players: [[real ? "p8" : "p16"], []],
    picks: [
      [],
      [
        l.picks.find(
          (k) => k.owner === b.id && k.year === l.season + 1 && k.round === (real ? 3 : 2),
        ).id,
      ],
    ],
  };
  return { x, l, b, d };
}

for (const real of [false, true])
  test(
    "M38 identical rental and young core, " + (real ? "supplied opening" : "generated"),
    async () => {
      const { x, l, b, d } = await setup(real);
      l.date = d.date = x.seasonDates(l.season).deadline;
      const core = l.players[real ? "p46" : "p52"];
      assert.equal(core.clubId, b.id);
      const answers = [];
      for (const plan of ["Contending", "Building", "Rebuilding"]) {
        b.plan = plan;
        const before = JSON.stringify(l);
        assert.equal(x.availableForTrade(l, core), plan !== "Rebuilding");
        const v = x.judge(l, d);
        assert.deepEqual(v.problems, []);
        assert.equal(JSON.stringify(l), before);
        const saved = x.checkLeague(JSON.parse(before));
        assert.deepEqual(x.judge(saved, d), v);
        assert.equal(x.availableForTrade(saved, saved.players[core.id]), plan !== "Rebuilding");
        answers.push(v);
      }
      assert.deepEqual(
        answers.map((v) => v.ok),
        [true, true, false],
      );
      assert.match(answers[0].text, /improves their current lineup/);
      assert.match(answers[1].text, /improves their current lineup/);
      assert.match(answers[2].text, /longer control/);
      assert.deepEqual(answers[0].caps, answers[2].caps);
      const regular = x.addDays(l.date, -22);
      l.date = d.date = regular;
      assert.ok(x.judge(l, d).give < answers[2].give);
      l.date = d.date = x.addDays(regular, 22);
      l.config.tradeDeadline = false;
      assert.doesNotMatch(x.judge(l, d).text, /longer control/);
      l.config.tradeDeadline = true;
      core.request = { date: l.date };
      assert.ok(x.availableForTrade(l, core));
      delete core.request;
      l.config.clubIdentity = false;
      assert.ok(x.availableForTrade(l, core));
      assert.doesNotMatch(x.judge(l, d).text, /longer control/);
    },
  );

test("M38 next-year extensions change price without changing today's legality", async () => {
  const { x, l, b, d } = await setup();
  b.plan = "Contending";
  const rental = l.players.p16;
  rental.contract.next = { salary: 16000000, years: 2 };
  const free = x.judge(l, d);
  assert.ok(free.ok);
  for (const id of ["p48", "p42"]) l.players[id].contract.next = { salary: 11000000, years: 3 };
  const before = x.nextLineupCost(l, b.id);
  assert.equal(before.forecast, null);
  assert.equal(before.room, 10400000);
  const after = x.nextLineupCost(x.project(l, d).after, b.id);
  assert.equal(after.room, -5600000);
  assert.equal(after.vacancies, 2);
  const tight = x.judge(l, d);
  assert.deepEqual(tight.caps, free.caps);
  assert.deepEqual(tight.problems, []);
  assert.equal(tight.ok, false);
  assert.match(tight.text, /next season/);
  assert.equal(tight.give - free.give, 4);
  assert.deepEqual(x.judge(x.checkLeague(JSON.parse(JSON.stringify(l))), d), tight);
  d.retain = { p16: 0.5 };
  assert.equal(
    x.nextLineupCost(x.project(l, d).after, b.id).room,
    after.room,
    "retention expires before extension",
  );
  l.date = d.date = x.forecastDay(l.season);
  assert.equal(x.nextLineupCost(l, b.id).forecast, x.capForecast(l));
  l.config.cap = 50000000;
  assert.ok(x.judge(l, d).problems.some((t) => t.includes("over the cap")));
});

test("M38 minimum replacements count short centres once and include retained and dead salary", async () => {
  const { x, l, b } = await setup();
  const own = x.roster(l, b.id);
  for (const p of own) {
    p.contract.years = 2;
    delete p.contract.next;
    if (p.position === "C") p.position = "LW";
  }
  const cost = x.nextLineupCost(l, b.id);
  assert.equal(cost.vacancies, 3);
  l.dead.push({ clubId: b.id, playerId: "p16", amount: 1000000, years: 2 });
  l.players.p16.contract.years = 2;
  l.players.p16.contract.retained = [{ clubId: b.id, amount: 500000, years: 2 }];
  assert.equal(x.nextLineupCost(l, b.id).room, cost.room - 1500000);
});

test("M38 training camp updates CPU horizons from the completed season", async () => {
  const { x, l, b } = await setup();
  l.phase = "Free agency";
  l.date = x.addDays(x.seasonDates(l.season).camp, -1);
  const bottom = l.clubs.at(-1);
  bottom.plan = "Contending";
  b.plan = "Rebuilding";
  l.history = [
    {
      season: l.season,
      standings: l.clubs.map((c, i) => ({ clubId: c.id, gp: 28, pts: 40 - i * 3 })),
      champion: l.user,
      awards: [],
    },
  ];
  const { league } = await x.advance(l, { info: { id: l.engine } }, "day");
  assert.equal(league.phase, "Training camp");
  assert.equal(x.clubOf(league, b.id).plan, "Contending");
  assert.equal(x.clubOf(league, bottom.id).plan, "Rebuilding");
  assert.equal(b.plan, "Rebuilding");
});

test("M38 deadline changes the actual decision and distinguishes control from a rental", async () => {
  const { x, l, b, d } = await setup();
  b.plan = "Rebuilding";
  d.picks[1] = [
    l.picks.find((k) => k.owner === b.id && k.year === l.season + 1 && k.round === 3).id,
  ];
  const deadline = x.seasonDates(l.season).deadline;
  l.date = d.date = x.addDays(deadline, -22);
  assert.ok(x.judge(l, d).ok);
  l.date = d.date = x.addDays(deadline, -21);
  const late = x.judge(l, d);
  assert.deepEqual(late.problems, []);
  assert.equal(late.ok, false);
  assert.match(late.text, /longer control/);
  const p = l.players.p16;
  p.birth = "2002-01-01";
  assert.equal(x.restricted(l, p), true);
  const restricted = x.judge(l, d);
  l.config.tradeDeadline = false;
  assert.equal(x.judge(l, d).give, restricted.give);
  l.config.tradeDeadline = true;
  b.plan = "Contending";
  d.players[0] = ["p23"];
  d.picks[1] = [
    l.picks.find((k) => k.owner === b.id && k.year === l.season + 1 && k.round === 1).id,
  ];
  assert.match(x.judge(l, d).text, /would not improve/);
  l.players.p23.contract.next = { salary: 2000000, years: 2 };
  assert.doesNotMatch(x.judge(l, d).text, /would not improve/);
  l.date = d.date = x.addDays(deadline, 1);
  assert.match(x.judge(l, d).text, /deadline has passed/);
});

test("M38 actual final sets draft direction before free agency, including after reload", async () => {
  const { x: z, l: start } = await require("../fixtures/shortBracket.cjs")();
  const { x } = await setup();
  let l = start;
  for (const c of l.clubs) c.plan = "Rebuilding";
  for (let i = 0; i < 24 && l.phase === "Playoffs"; i++) {
    l = (await z.advance(l, z.quickEngine, "day")).league;
    if (l.phase === "Playoffs") assert.ok(l.clubs.every((c) => c.plan === "Rebuilding"));
  }
  assert.equal(l.phase, "Draft");
  const finalist = [l.history[0].champion, l.history[0].runnerUp].find((id) => id !== l.user);
  assert.equal(x.clubOf(l, finalist).plan, "Contending");
  assert.equal(x.clubOf(l, l.user).plan, "Rebuilding");
  assert.equal(x.nextLineupCost(l, finalist).forecast, null);
  const plans = l.clubs.map((c) => c.plan);
  l = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(
    l.clubs.map((c) => c.plan),
    plans,
  );
  l.date = x.addDays(x.seasonDates(l.season).market, -1);
  const summer = (await z.advance(l, z.quickEngine, "day")).league;
  assert.equal(summer.phase, "Free agency");
  assert.deepEqual(
    summer.clubs.map((c) => c.plan),
    plans,
  );
  assert.deepEqual(
    x.checkLeague(JSON.parse(JSON.stringify(summer))).clubs.map((c) => c.plan),
    plans,
  );
});

test("M38 completed seasons distinguish a retool from sustained decline without table-order or single-game signals", async () => {
  const { x, l, b } = await setup();
  const { reviewClubs, directionReview } =
    await import("../../src/renderer/sim/franchise/clubDirection.mts");
  const season = (year, pts) => ({
    year,
    champion: l.user,
    runnerUp: l.clubs[2].id,
    standings: l.clubs.map((c) => ({ clubId: c.id, gp: 28, pts: c === b ? pts : 28 })),
  });
  const rng = l.rng;
  b.plan = "Contending";
  l.schedule[0].result = { score: [0, 5], finish: "Regulation" };
  reviewClubs(l);
  assert.equal(b.plan, "Contending");
  l.history = [season(2026, 12), season(2025, 43)];
  reviewClubs(l);
  assert.equal(b.plan, "Building");
  assert.match(directionReview(l, b.id).reason, /retool/);
  assert.equal(directionReview(l, l.user), null);
  l.history.unshift(season(2027, 13));
  reviewClubs(l);
  assert.equal(b.plan, "Rebuilding");
  reviewClubs(l);
  assert.equal(b.plan, "Rebuilding");
  l.history = [season(2028, 26)];
  reviewClubs(l);
  assert.equal(b.plan, "Building");
  l.history = [season(2029, 28)];
  l.history[0].standings.reverse();
  reviewClubs(l);
  assert.equal(b.plan, "Building");
  l.history = [season(2030, 43)];
  l.config.clubIdentity = false;
  reviewClubs(l);
  assert.equal(b.plan, "Building");
  assert.equal(l.rng, rng);
});

test("M38 reasons respect legality, core players and neutral preview", async () => {
  const { x, l, b, d } = await setup();
  l.date = d.date = x.seasonDates(l.season).deadline;
  b.plan = "Rebuilding";
  d.players[1] = ["p52"];
  d.picks[1] = [];
  const v = x.judge(l, d);
  assert.deepEqual(v.problems, []);
  assert.ok(v.text.includes(l.players.p52.name));
  assert.match(v.text, /build around/);
  assert.doesNotMatch(v.text, /potential|rating|[0-9]/i);
  l.date = x.addDays(l.date, 1);
  const shut = x.judge(l, d);
  assert.equal(shut.text, shut.problems[0]);
});

test("M38 identical active proposals do not repeat after reload, changed terms must wait for the open bid to close", async () => {
  const { x } = await setup();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 12 });
  l.date = "2027-01-10";
  x.clubOf(l, l.players.p78.clubId).plan = "Rebuilding";
  l.rng = 3662734236;
  x.incomingOffer(l);
  assert.equal(l.offers.length, 1);
  const copy = x.checkLeague(JSON.parse(JSON.stringify(l)));
  copy.rng = 3662734236;
  x.incomingOffer(copy);
  assert.deepEqual(copy.offers, l.offers);
  assert.equal(copy.rng, l.rng);
  copy.offers[0].retain = { p78: 0.25 };
  copy.rng = 3662734236;
  x.incomingOffer(copy);
  assert.equal(copy.offers.length, 1);
  assert.deepEqual(copy.offers[0].retain, { p78: 0.25 });
  assert.equal(copy.rng, l.rng);
});
