const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "clubs", "season"].map(
        (n) => import("../../src/renderer/sim/franchise/" + n + ".mts"),
      ),
    )),
  );
test("M11: a contender keeps a signed star even when offered the whole draft", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 1 });
  const star = Object.values(l.players).find(
    (p) => p.status === "club" && p.clubId !== l.user && x.overall(p) >= 88 && p.position !== "G",
  );
  const c = x.clubOf(l, star.clubId);
  c.plan = "Contending";
  delete star.contract.clause;
  star.contract.years = 4;
  l.config.cap *= 2;
  l.config.floor = 0;
  const offer = {
    id: "d",
    date: l.date,
    clubs: [l.user, c.id],
    players: [[], [star.id]],
    picks: [l.picks.filter((k) => k.owner === l.user).map((k) => k.id), []],
  };
  assert.equal(x.judge(l, offer).ok, false);
  assert.equal(x.availableForTrade(l, star), false);
  star.request = { date: l.date };
  assert.equal(x.availableForTrade(l, star), true);
  delete star.request;
  star.contract.years = 1;
  star.birth = "1996-06-13";
  assert.equal(x.availableForTrade(l, star), true);
  star.contract.next = { salary: star.contract.salary, years: 3 };
  assert.equal(x.availableForTrade(l, star), false);
  c.plan = "Rebuilding";
  assert.equal(x.availableForTrade(l, star), true);
});
test("M11: counting one pick twice never buys a return and stale offers cannot be replayed", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 11 });
  const id = l.clubs.find((c) => c.id !== l.user).id;
  const k = l.picks.find((p) => p.owner === l.user).id;
  const d = { id: "d", date: l.date, clubs: [l.user, id], players: [[], []], picks: [[k, k], []] };
  assert.equal(x.judge(l, d).ok, false);
  d.picks[0].pop();
  const n = x.trade(l, d);
  assert.throws(() => x.trade(n, d), /moved/);
});
test("M11: a rental cannot turn a second into a first by passing through the user", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 11, clubs: 8, playoffClubs: 4, games: 28 });
  l.config.roster = 26;
  l.config.floor = 0;
  l.config.cap *= 1.3;
  const [a, b] = l.clubs.filter((c) => c.id !== l.user);
  a.plan = "Rebuilding";
  b.plan = "Contending";
  const p = l.players.p38;
  delete p.contract.clause;
  p.contract.years = 1;
  p.birth = "1997-01-01";
  p.request = { date: l.date };
  const buy = {
    id: "a",
    date: l.date,
    clubs: [l.user, a.id],
    players: [[], [p.id]],
    picks: [["2027-2-nor"], []],
  };
  const sell = {
    id: "b",
    date: l.date,
    clubs: [l.user, b.id],
    players: [[p.id], []],
    picks: [[], ["2028-1-ced"]],
  };
  assert.equal(
    x.judge(l, buy).ok && x.judge(x.trade(l, buy), sell).ok,
    false,
    "no opening-day flip for a future first",
  );
  // Give the user the earliest second and the contender the last first explicitly.
  // Opening roster storage order no longer grants the user the best pick.
  l.phase = "Draft";
  l.date = x.seasonDates(l.season).draft;
  l.draft = {
    order: [l.user, ...l.clubs.map((c) => c.id).filter((id) => id !== l.user && id !== b.id), b.id],
    made: [],
  };
  buy.date = sell.date = l.date;
  sell.picks[1] = ["2027-1-ced"];
  l.config.nhlRules = false;
  const after = x.trade(l, buy);
  assert.ok(x.judge(after, sell).ok, "the former rules accept both trades");
  l.config.nhlRules = after.config.nhlRules = true;
  assert.equal(x.judge(l, buy).ok && x.judge(after, sell).ok, false);
});
test("M11: a pick already used at the draft cannot buy another pick", async () => {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 4, clubs: 8, playoffClubs: 4, games: 28 });
  const foe = l.clubs.find((c) => c.id !== l.user).id;
  const used = l.picks.find((k) => k.owner === l.user && k.year === l.season + 1 && k.round === 1);
  const back = l.picks.find((k) => k.owner === foe && k.round === 5);
  l.phase = "Draft";
  l.draft = {
    order: l.clubs.map((c) => c.id),
    made: [{ pickId: used.id, clubId: l.user, overall: 1 }],
  };
  const d = {
    id: "used",
    date: l.date,
    clubs: [l.user, foe],
    players: [[], []],
    picks: [[used.id], [back.id]],
  };
  assert.equal(x.judge(l, d).ok, false);
});
