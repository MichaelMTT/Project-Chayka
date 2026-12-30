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
