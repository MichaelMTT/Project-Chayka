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

test("goalies appear before opening night and stats never create an early award winner", async () => {
  const x = await load(),
    l = league(x);
  const goalies = x.roster(l, l.user).filter((p) => p.position === "G");
  const race = (preview) =>
    x.awardRaces(l, undefined, preview).find((r) => r.name === "Top goalie");
  assert.deepEqual(race(false).list, []);
  assert.ok(
    goalies.every((p) =>
      race(true).list.some((r) => r.playerId === p.id && r.value === "No games"),
    ),
  );
  l.stats[goalies[0].id] = { ...x.blank(l.season, false, l.user), gp: 1, sa: 30, ga: 2 };
  assert.equal(race(true).list[0].value, ".933 provisional");
  assert.deepEqual(race(false).list, []);
  l.stats[goalies[0].id].gp = 8;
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
  assert.deepEqual(ids(saved), [debut.id]);
});
