// J24, second part: close teammates, and how a room takes a trade or a healthy scratch.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["condition", "core", "create", "friends", "leaders", "market", "morale", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
/** A season in which every club has its letters and nobody is a friend yet */
const started = (x) => {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 12 });
  l.phase = "Regular season";
  l.date = "2026-11-02";
  x.settleLeaders(l);
  for (const c of l.clubs) c.together = {};
  // Everyone the same age group and from different places, so that only the test makes friends.
  Object.values(l.players).forEach((p, i) => {
    p.career = [];
    p.nation = "N" + i;
    p.birth = `${1984 + (i % 7) * 3}-01-01`;
  });
  return l;
};
const skaters = (x, l) =>
  x
    .roster(l, l.user)
    .filter((p) => p.position !== "G")
    .sort((a, b) => x.overall(b) - x.overall(a));
const unit = (...ps) =>
  ps
    .map((p) => p.id)
    .sort()
    .join("+");
const reason = (x, l, p, start) => x.moraleReasons(l, p).filter((r) => r.label.startsWith(start));
const deal = (l, sent, got = []) => ({
  id: "t",
  date: l.date,
  clubs: [l.user, l.clubs.find((c) => c.id !== l.user).id],
  players: [sent, got],
  picks: [[], []],
});

test("friendship follows from years, lines and home country, and says why", async () => {
  const x = await load(),
    l = started(x),
    [a, b, c] = skaters(x, l);
  const of = (p) => x.friendsOf(l, l.user).get(p.id);
  assert.ok(!of(a).some((q) => q.id === b.id));
  x.clubOf(l, l.user).together = { [unit(a, b, c)]: 25 };
  a.nation = b.nation = "FIN";
  const mate = of(a).find((q) => q.id === b.id);
  assert.ok(mate.why.includes("linemates") && mate.why.includes("same home country"));
  for (const p of [a, c])
    p.career = [1, 2, 3, 4].map((n) => ({ season: l.season - n, clubId: l.user, gp: 80 }));
  assert.equal(of(a)[0].id, c.id);
  assert.ok(of(a)[0].why.includes("4 seasons together"));
  for (const list of x.friendsOf(l, l.user).values()) assert.ok(list.length <= 3);
});

test("a trade is minded once by each player, for the strongest reason, and fades", async () => {
  const x = await load(),
    l = started(x),
    club = x.clubOf(l, l.user);
  const captain = l.players[club.leaders.captain],
    mate = skaters(x, l).find((p) => p !== captain && !club.leaders.alternates.includes(p.id));
  // Friend, veteran and team without a captain at once
  mate.birth = "1990-01-01";
  club.together = { [unit(captain, mate)]: 40 };
  mate.nation = captain.nation;
  const foreseen = x.roomAfter(l, l.user, [captain.id], []);
  assert.equal(foreseen.by[mate.id].why, "friend");
  assert.ok(foreseen.lines.some((t) => t.includes(mate.name)));
  assert.equal(club.trades, undefined, "looking changes nothing");
  x.feelTrade(l, deal(l, [captain.id]));
  assert.deepEqual(club.trades[0].by, foreseen.by, "what was shown is what happens");
  captain.clubId = deal(l, []).clubs[1];
  x.settleLeaders(l);
  assert.equal(club.leaders.left.id, captain.id);
  const minded = () => [
    ...reason(x, l, mate, "Misses"),
    ...reason(x, l, mate, "Thinks the club"),
    ...reason(x, l, mate, "Questions"),
    ...reason(x, l, mate, "The captain is gone"),
  ];
  assert.equal(minded().length, 1);
  const { by } = minded()[0];
  // Others who do not mind the trade itself still notice the empty place, once.
  const other = x.roster(l, l.user).find((p) => !club.trades[0].by[p.id]);
  if (other) assert.equal(reason(x, l, other, "The captain is gone").length, 1);
  l.date = x.addDays(l.date, 30);
  assert.ok(minded()[0].by > by);
  // A friend who comes back is not missed.
  captain.clubId = l.user;
  assert.equal(reason(x, l, mate, "Misses").length, 0);
  captain.clubId = deal(l, []).clubs[1];
  l.date = x.addDays(l.date, x.FADES);
  assert.equal(minded().length, 0);
  x.settleTrades(l);
  assert.equal(club.trades, undefined);
});

test("veterans mind selling, young players do not, and a fair return settles it", async () => {
  const x = await load(),
    l = started(x),
    club = x.clubOf(l, l.user);
  const letters = [club.leaders.captain, ...club.leaders.alternates];
  const team = x.roster(l, l.user);
  const star = skaters(x, l).find((p) => !letters.includes(p.id));
  star.ratings = Object.fromEntries(Object.keys(star.ratings).map((k) => [k, 95]));
  const sold = x.roomAfter(l, l.user, [star.id], []).by;
  let old = 0;
  for (const p of team) {
    if (p === star) continue;
    const why = sold[p.id]?.why;
    if (x.ageOf(l, p) >= 30 && x.quality(p) >= 76) {
      assert.equal(why, "selling");
      old++;
    } else assert.equal(why, letters.includes(p.id) ? "leaders" : undefined);
  }
  assert.ok(old);
  // After years without the playoffs they want to win already, which is the same complaint.
  const years = structuredClone(l);
  years.history = [1, 2].map((n) => ({
    year: l.season - n,
    champion: l.clubs[1].id,
    awards: [],
    standings: l.clubs
      .filter((c) => c.id !== l.user)
      .concat(club)
      .map((c) => ({ clubId: c.id })),
  }));
  const tired = Object.values(x.roomAfter(years, l.user, [star.id], []).by);
  assert.ok(!tired.some((t) => t.why === "selling"));
  const same = Object.values(l.players).find((p) => p.clubId === deal(l, []).clubs[1]);
  same.ratings = { ...star.ratings };
  same.position = star.position;
  assert.deepEqual(x.roomAfter(l, l.user, [star.id], [same.id]).by, {});
  // The other club's veterans like it, for as long as the seller's mind it.
  const theirs = x.roomAfter(l, same.clubId, [], [star.id]).by;
  const glad = Object.keys(theirs).map((id) => l.players[id]);
  assert.ok(glad.length);
  for (const p of glad) assert.ok(theirs[p.id].why === "buying" && x.ageOf(l, p) >= 30);
  // Someone with the affiliate is no loss for the room.
  star.status = "minors";
  assert.deepEqual(x.roomAfter(l, l.user, [star.id], []).by, {});
});

test("a leader scratched while healthy bothers friends, an injury or a suspension nobody", async () => {
  const x = await load(),
    l = started(x),
    club = x.clubOf(l, l.user);
  const captain = skaters(x, l)[0];
  club.leaders = { captain: captain.id, alternates: [] };
  const mate = skaters(x, l)[1];
  club.together = { [unit(captain, mate)]: 40 };
  mate.nation = captain.nation;
  let n = 0;
  for (const g of l.schedule)
    if ([g.home, g.away].includes(l.user) && n++ < 10) {
      g.date = "2026-10-20";
      g.result = { score: [3, 2], finish: "REG", shots: [30, 30], goals: [] };
    }
  for (const p of x.roster(l, l.user))
    l.stats[p.id] = { gp: p === captain ? 1 : 10, toi: p === captain ? 900 : 9000, g: 0, a: 0 };
  const wants = () => reason(x, l, mate, "Wants " + captain.name).length;
  assert.equal(wants(), 1);
  assert.equal(reason(x, l, captain, "Hardly plays").length, 1);
  captain.injury = { description: "Knee", until: "2026-12-01" };
  assert.equal(wants() + reason(x, l, captain, "Hardly plays").length, 0);
  captain.injury = null;
  captain.suspension = { reason: "Boarding", games: 1 };
  assert.equal(wants() + reason(x, l, captain, "Hardly plays").length, 0);
  // Games missed that way do not count afterwards either.
  x.serveSuspensions(
    l,
    l.schedule.find((g) => [g.home, g.away].includes(l.user)),
    {},
  );
  assert.equal(captain.suspension, null);
  assert.equal(wants() + reason(x, l, captain, "Hardly plays").length, 0);
});

test("careers without it open, and damaged trades are refused", async () => {
  const x = await load(),
    l = started(x);
  const ok = structuredClone(l);
  for (const p of Object.values(ok.players)) p.nation = "CAN";
  assert.ok(x.checkLeague(structuredClone(ok)));
  const club = ok.clubs[0];
  club.trades = [{ date: ok.date, sent: ["a"], by: { b: { why: "friend", id: "a" } } }];
  assert.ok(x.checkLeague(structuredClone(ok)));
  for (const bad of [
    {},
    [{ date: "2099-01-01", sent: [], by: {} }],
    [{ date: ok.date, sent: ["a"], by: { b: { why: "toString", id: "a" } } }],
    [{ date: ok.date, sent: "a", by: {} }],
  ]) {
    club.trades = bad;
    assert.throws(() => x.checkLeague(structuredClone(ok)), /trades is damaged/);
  }
});

test("December 19 acquisitions stay out of January 10 CPU trades (#144)", async () => {
  const x = await load();
  const l = started(x);
  const [a, b] = l.clubs.filter((c) => c.id !== l.user);
  const players = [a, b].map((c) => x.roster(l, c.id).find((p) => x.availableForTrade(l, p)));
  l.date = "2026-12-19";
  x.swap(l, {
    clubs: [a.id, b.id],
    players: players.map((p) => [p.id]),
    picks: [[], []],
  });
  for (const c of [a, b]) for (const t of c.trades ?? []) t.by = {};
  l.date = "2027-01-10";
  x.settleTrades(l);
  for (const p of players) {
    assert.ok(x.availableForTrade(l, p), "human negotiations unchanged");
    assert.ok(l.clubs.some((c) => c.trades?.some((t) => t.sent.includes(p.id))));
    assert.ok(x.recentlyTraded(l).has(p.id));
  }
  l.date = x.addDays("2026-12-19", 59);
  assert.equal(x.recentlyTraded(l).size, 2);
  l.date = x.addDays(l.date, 1);
  assert.equal(x.recentlyTraded(l).size, 0);
});

test("CPU clubs give a new acquisition time before listing or offering him (#197)", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 12 });
  l.phase = "Regular season";
  l.date = "2027-01-10";
  const p = l.players.p78;
  const club = x.clubOf(l, p.clubId);
  club.plan = "Rebuilding";
  const listed = () => x.tradeBlock(l).some((r) => r.p.id === p.id);
  const offered = () => {
    const copy = structuredClone(l);
    copy.rng = 3662734236; // The CPU offers its pending free agent for p6.
    x.incomingOffer(copy);
    return copy.offers.some((o) => o.players[0].includes(p.id));
  };
  assert.ok(listed() && offered());
  const sent = { date: "2026-12-19", sent: [p.id], by: {} };
  x.clubOf(l, l.user).trades = [sent];
  assert.deepEqual([listed(), offered()], [false, false]);
  assert.ok(x.availableForTrade(l, p), "can negotiate directly");
  l.config.clubIdentity = false;
  assert.equal(listed(), false);
  p.request = { date: l.date, reason: "Wants a bigger role" };
  assert.equal(listed(), true);
  delete p.request;
  l.config.clubIdentity = true;
  const limit = l.config.roster;
  l.config.roster = x.payroll(l, club.id).count - 1;
  assert.ok(listed(), "over the roster limit");
  l.config.roster = limit;
  const cap = l.config.cap;
  l.config.cap = x.payroll(l, club.id).used - 1;
  assert.ok(listed(), "over the cap");
  l.config.cap = cap;

  l.date = x.addDays(sent.date, 59);
  l.config.tradeDeadline = false;
  assert.deepEqual([listed(), offered()], [false, false]);
  l.date = x.addDays(sent.date, 60);
  assert.ok(listed() && offered());

  l.config.tradeDeadline = true;
  l.date = x.seasonDates(l.season).deadline;
  sent.date = x.addDays(l.date, -7);
  assert.ok(listed() && offered(), "seller can shop a rental at the deadline");
  assert.ok(x.recentlyTraded(l).has(p.id), "CPU re-trade guard still applies");
});
