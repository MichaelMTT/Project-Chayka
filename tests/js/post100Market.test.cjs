const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["art", "core", "create", "market", "moments", "records", "season", "storage"].map(
        (file) => import(root + file + ".mts"),
      ),
    )),
  );
const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 20, seed: 47 });

test("an unclaimed NHL contract remains with its club and is not an October free agent", async () => {
  const x = await load(),
    l = league(x);
  const club = l.clubs.find((c) => c.id !== l.user);
  const player = x.roster(l, club.id).find((p) => p.position === "RW");
  Object.assign(player, {
    birth: "1996-10-08",
    ratings: Object.fromEntries(Object.keys(player.ratings).map((key) => [key, 85])),
    firstDeal: { age: 20, season: 2016 },
    contract: { salary: 8_800_000, years: 5, entry: false, openingHit: 8_800_000 },
  });
  l.date = "2026-10-16";
  l.config.roster = 20; // No rival can receive a claim.
  x.waive(l, player);
  assert.equal(l.waivers.filter((w) => w.playerId === player.id).length, 1);
  l.date = x.addDays(l.date, 1);
  x.settleWaivers(l, []);
  const resumed = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const signed = resumed.players[player.id];
  assert.equal(signed.status, "minors");
  assert.equal(signed.clubId, club.id);
  assert.equal(signed.contract.salary, 8_800_000);
  assert.equal(signed.contract.years, 5);
  assert.ok(!x.bestFree(resumed, () => true).some((p) => p.id === player.id));
  assert.throws(
    () => x.offerContract(resumed, player.id, { salary: 2_000_000, years: 6 }),
    /under contract/,
  );
});

test("a genuine 85 OVR October free agent rejects six years at $2m and emergency signing respects value", async () => {
  const x = await load(),
    l = league(x);
  const player = Object.values(l.players).find((p) => p.status === "free" && p.position === "C");
  Object.assign(player, {
    birth: "1996-10-08",
    potential: 85,
    ratings: Object.fromEntries(Object.keys(player.ratings).map((key) => [key, 85])),
  });
  l.date = "2026-10-16";
  l.config.roster = 26;
  assert.equal(x.overall(player), 85);
  assert.equal(x.bestFree(l, (p) => p.position === "C")[0].id, player.id);
  const { demand } = x.talksWith(l, player);
  assert.ok(demand.salary > 3_000_000, String(demand.salary));
  const n = x.offerContract(l, player.id, { salary: 2_000_000, years: 6 });
  assert.notEqual(n.reply.answer, "accept");
  assert.equal(n.league.players[player.id].status, "free");
  const fair = x.offerContract(l, player.id, demand);
  assert.equal(fair.reply.answer, "accept");
  const club = l.clubs.find((c) => c.id !== l.user);
  l.config.cap = x.payroll(l, club.id).used;
  const replacement = x.signSomeone(l, club.id, "C");
  assert.notEqual(replacement.id, player.id);
  assert.equal(player.status, "free");
});

test("local roster uses explicit free-agent evidence and never deduces it from blank membership", async () => {
  const x = await load();
  const art = x.artFrom({
    clubs: "city,nickname,short,field,trim,division\nTest,Club,TST,#123456,#abcdef,One",
    players: [
      "first_name,last_name,birth_date,team,league,position,jersey,status",
      "Genuine,Free,1997-06-06,,NHL,C,31,UFA",
      "Missing,Club,1997-06-06,,,C,32,",
      "Has,Contract,1997-06-06,Free Agents,NHL,LW,33,",
      "Has,Contract,1997-06-06,Test Club,NHL,LW,33,",
    ].join("\n"),
  });
  assert.deepEqual(
    art.freeAgents.map((p) => p.name),
    ["Genuine Free"],
  );
  const l = league(x);
  const teams = l.clubs.map((look) => ({ look, players: x.roster(l, look.id) }));
  const fresh = x.createLeague(l.config, l.user, teams, art.freeAgents);
  assert.equal(x.bestFree(fresh, (p) => p.real)[0].name, "Genuine Free");
  assert.ok(!Object.values(league(x).players).some((p) => p.real));
});

test("the goalie race waits for real appearances and never creates an early award winner", async () => {
  const x = await load(),
    l = league(x);
  const [starter, backup] = x.roster(l, l.user).filter((p) => p.position === "G");
  const race = (preview) =>
    x.awardRaces(l, undefined, preview).find((r) => r.name === "Top goalie");
  assert.deepEqual(race(false).list, []);
  assert.deepEqual(race(true).list, []);
  l.stats[backup.id] = { ...x.blank(l.season, false, l.user), sa: 30 };
  l.stats[starter.id] = { ...x.blank(l.season, false, l.user), gp: 1 };
  assert.deepEqual(race(true).list, []);
  Object.assign(l.stats[starter.id], { sa: 30, ga: 2 });
  assert.deepEqual(
    race(true).list.map(({ playerId, value }) => [playerId, value]),
    [[starter.id, ".933 provisional"]],
  );
  assert.deepEqual(race(false).list, []);
  l.stats[starter.id].gp = 8;
  assert.equal(race(false).list[0].value, ".933");
});

test("rookie race uses recorded appearances and explicit opening eligibility after a save", async () => {
  const x = await load(),
    l = league(x);
  const [rookie, veteran, previous, debut] = x.roster(l, l.user).filter((p) => p.position !== "G");
  for (const p of [rookie, veteran, previous, debut]) {
    p.birth = "2006-01-01";
    l.stats[p.id] = { ...x.blank(l.season, false, l.user), gp: 1, a: 2 };
  }
  rookie.real = veteran.real = true;
  rookie.openingRookie = l.season;
  previous.career.push({ ...x.blank(l.season - 1, false, l.user), gp: 26 });
  debut.minors = [{ ...x.blank(l.season - 1, false, l.user), gp: 26 }];
  const ids = (n) =>
    x
      .awardRaces(n)
      .find((r) => r.name === "Top rookie")
      .list.map((p) => p.playerId);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(ids(saved), [rookie.id, debut.id]);
  saved.players[rookie.id].career.push(saved.stats[rookie.id]);
  saved.season++;
  assert.deepEqual(ids(saved), [rookie.id, debut.id]);
  saved.players[rookie.id].career[0].gp = 6;
  assert.deepEqual(ids(saved), [debut.id]);
});

test("NHL rookie race applies September age and prior regular-season game limits", async () => {
  const x = await load(),
    l = league(x);
  const cases = [
    { name: "25 games in one prior season", prior: [[1, 25]], eligible: true },
    { name: "26 games in one prior season", prior: [[1, 26]], eligible: false },
    {
      name: "six games in two nonconsecutive seasons",
      prior: [
        [1, 6],
        [3, 6],
      ],
      eligible: false,
    },
    {
      name: "five games in several seasons",
      prior: [
        [1, 5],
        [2, 5],
        [3, 5],
      ],
      eligible: true,
    },
    {
      name: "games for two clubs in one season",
      prior: [
        [1, 13],
        [1, 13],
      ],
      eligible: false,
    },
    { name: "past playoffs alone", prior: [[1, 26, true]], eligible: true },
    { name: "current season ignored", prior: [[0, 26]], eligible: true },
    { name: "turns 26 on Sept 15", birthday: "09-15", prior: [], eligible: false },
    { name: "turns 26 on Sept 16", birthday: "09-16", prior: [], eligible: true },
  ];
  const skaters = x.roster(l, l.user).filter((p) => p.position !== "G");
  for (const [i, { prior, birthday = "09-16" }] of cases.entries()) {
    const p = skaters[i];
    p.birth = `${l.season - 26}-${birthday}`;
    p.career = prior.map(([back, gp, playoffs = false], j) => ({
      ...x.blank(l.season - back, playoffs, l.clubs[j].id),
      gp,
    }));
    p.minors = [{ ...x.blank(l.season - 1, false, l.user), gp: 40 }];
    l.stats[p.id] = { ...x.blank(l.season, false, l.user), gp: 35, a: 12 };
  }
  const ids = (n) =>
    x
      .awardRaces(n)
      .find((r) => r.name === "Top rookie")
      .list.map((p) => p.playerId);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  for (const [i, { name, eligible }] of cases.entries()) {
    assert.equal(ids(saved).includes(skaters[i].id), eligible, name);
  }
  assert.deepEqual(ids({ ...saved, level: "AHL" }), []);
});

test("cap repair keeps a signed top-six winger, replaces a pending goalie and counts his full charge", async () => {
  const x = await load(),
    l = league(x);
  const id = l.clubs.find((c) => c.id !== l.user).id;
  const team = x.roster(l, id);
  const scorer = team.find((p) => p.position === "RW");
  Object.assign(scorer, {
    ratings: Object.fromEntries(Object.keys(scorer.ratings).map((key) => [key, 85])),
    birth: "1996-10-08",
    firstDeal: { age: 20, season: 2016 },
    contract: { salary: 8_800_000, years: 5, entry: false, openingHit: 8_800_000 },
  });
  const goalie = team.find((p) => p.position === "G");
  goalie.firstDeal = { age: 20, season: 2016 };
  goalie.contract = { salary: 2_000_000, years: 2, entry: false };
  const before = x.payroll(l, id);
  x.waive(l, goalie);
  assert.equal(x.payroll(l, id).used, before.used);
  assert.ok(x.shortOf(team.filter((p) => x.available(l, p))));
  l.config.cap = before.used - 500_000;
  x.fitCap(l, id);
  assert.ok(x.payroll(l, id).space >= 0);
  assert.equal(x.shortOf(x.roster(l, id).filter((p) => x.available(l, p))), null);
  assert.ok(x.payroll(l, id).count <= l.config.roster);
  assert.equal(scorer.status, "club");
  assert.ok(l.dead.every((d) => d.playerId !== scorer.id));
  assert.equal(scorer.clubId, id);
  assert.equal(scorer.contract.salary, 8_800_000);
  assert.equal(scorer.contract.years, 5);
  assert.equal(l.waivers.length, 1);
  assert.equal(l.waivers[0].playerId, goalie.id);
  assert.equal(
    x.payroll(l, id).active,
    x.roster(l, id).reduce((sum, p) => sum + x.hit(p), 0),
  );
  const next = x.checkLeague(JSON.parse(JSON.stringify(l)));
  next.date = x.addDays(next.date, 1);
  x.settleWaivers(next, []);
  assert.equal(next.players[goalie.id].status, "minors");
  assert.equal(next.players[goalie.id].contract.years, 2);
  assert.equal(next.waivers.length, 0);
});

test("a minimum emergency review never spends unused space on a high-priced free agent", async () => {
  const x = await load(),
    l = league(x);
  const p = Object.values(l.players).find((p) => p.status === "free" && p.position === "C");
  p.ratings = Object.fromEntries(Object.keys(p.ratings).map((key) => [key, 85]));
  l.config.cap *= 2;
  assert.ok(x.asks(l, p, l.user).salary > l.config.minimum);
  const signed = x.signSomeone(l, l.user, "C", new Set(), "one-way");
  assert.equal(signed.contract.salary, l.config.minimum);
  assert.equal(signed.contract.oneWay, true);
  assert.equal(p.status, "free");
});
