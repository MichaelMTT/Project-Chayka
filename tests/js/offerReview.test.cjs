const test = require("node:test");
const assert = require("node:assert/strict");
async function scenario() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "agenda", "offerReview", "storage", "market", "clubHistory"].map(
        (name) => import("../../src/renderer/sim/franchise/" + name + ".mts"),
      ),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 3 });
  const [partner, b] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  const clubs = [partner, l.user];
  const players = clubs.map((id) => [
    x.roster(l, id).find((p) => !p.contract.clause && p.position !== "G").id,
  ]);
  const d = { id: "live", date: l.date, clubs, players, picks: [[], []] };
  l.offers = [d];
  return { l, d, b, x };
}
test("pending proposal accepts once on the exact review and uses the current legality rules", async () => {
  const { l, d, x } = await scenario(),
    original = structuredClone(l);
  const answer = x.reviewOffer(l, d);
  const accepted = answer(l, "accept");
  assert.equal(accepted.players[d.players[0][0]].clubId, l.user);
  assert.equal(accepted.offers.length, 0);
  assert.equal(x.clubTradeReports(accepted).length, 1);
  assert.deepEqual(l, original);
  assert.throws(() => answer(accepted, "accept"), /no longer current/);
  const player = l.players[d.players[0][0]];
  player.clubId = l.user;
  assert.throws(() => answer(l, "accept"), /no longer with/);
  assert.equal(l.offers.length, 1);
  assert.equal(answer(l, "decline").offers.length, 0);
});
test("A to B to A and reload never restore the old league or authorize the old buttons", async () => {
  const { l, d, b, x } = await scenario(),
    answer = x.reviewOffer(l, d);
  const away = { ...l, user: b };
  assert.deepEqual(x.offersForClub(away), []);
  assert.equal(
    x.questions(away).some((q) => q.kind === "offer"),
    false,
  );
  const back = x.checkLeague(JSON.parse(JSON.stringify({ ...away, user: l.user })));
  back.office.trust = 38;
  for (const action of ["accept", "decline"]) {
    assert.throws(() => answer(away, action), /no longer current/);
    assert.throws(() => x.reviewOffer(away, d)(away, action), /no longer current/);
    assert.throws(() => answer(back, action), /no longer current/);
  }
  const declined = x.reviewOffer(back, back.offers[0])(back, "decline");
  assert.deepEqual(declined, { ...back, offers: [], closedOffers: [back.offers[0]] });
  assert.equal(declined.office.trust, 38);
});
test("reject missing, ambiguous, modified or expired terms even with the original proposal ID", async () => {
  const { l, d, x } = await scenario();
  for (const edit of [
    () => {
      l.offers = [];
    },
    () => l.offers.push(structuredClone(d)),
    () => {
      d.retain = { [d.players[0][0]]: 0.25 };
    },
    () => {
      d.moves = { [d.players[1][0]]: "minors" };
    },
    () => {
      d.terms = { pick: { top: 5 } };
    },
    () => {
      d.picks[0].push("pick");
    },
  ]) {
    const restore = structuredClone(d);
    l.offers = [d];
    const answer = x.reviewOffer(l, d);
    edit();
    for (const action of ["accept", "decline"])
      assert.throws(() => answer(l, action), /no longer current/);
    for (const key of Object.keys(d)) delete d[key];
    Object.assign(d, restore);
  }
  l.offers = [d];
  l.date = x.addDays(d.date, 6);
  assert.equal(x.offersForClub(l).length, 1);
  l.date = x.addDays(d.date, 7);
  assert.equal(x.offersForClub(l).length, 0);
  assert.throws(() => x.reviewOffer(l, d)(l, "accept"), /no longer current/);
});

test("#155 interactive runs stop before an open decision expires, including after reload", async () => {
  const { l, d, x, b } = await scenario();
  const { managedAdvance } = await import("../../src/renderer/sim/franchise/managedAdvance.mts");
  const { quickEngine } = await import("../../scripts/quick.mjs");
  l.phase = "Regular season";
  l.config.tradeDeadline = true;
  const deadline = x.seasonDates(l.season).deadline;
  d.date = l.date = x.addDays(deadline, -1);
  const first = await managedAdvance(l, quickEngine, "week");
  assert.equal(first.league.date, deadline);
  assert.match(first.note, /last day to answer a trade offer/);
  const n = x.checkLeague(JSON.parse(JSON.stringify(first.league)));
  const repeat = await managedAdvance(n, quickEngine, "month");
  assert.equal(repeat.league, n);
  assert.match(repeat.note, /Inbox/);
  assert.equal((await managedAdvance(n, quickEngine, "day")).league.date, x.addDays(deadline, 1));
  const declined = x.reviewOffer(n, n.offers[0])(n, "decline");
  assert.ok((await managedAdvance(declined, quickEngine, "week")).league.date > deadline);
  const other = { ...n, offers: [{ ...d, clubs: [d.clubs[0], b] }] };
  assert.ok((await managedAdvance(other, quickEngine, "week")).league.date > deadline);
});

test("withdrawn returns stay on cooldown when the original target remains", async () => {
  const { l, d, x } = await scenario();
  const target = x.roster(l, l.user).find((p) => !d.players[1].includes(p.id));
  const withdrawn = { ...d, id: "another", players: [d.players[0], [target.id]] };
  l.offers.push(withdrawn);
  const accepted = x.reviewOffer(l, d)(l, "accept");
  assert.equal(accepted.players[target.id].clubId, l.user);
  assert.deepEqual(accepted.closedOffers, [withdrawn]);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(accepted)));
  saved.date = x.addDays(saved.date, 10);
  const { cooling } = await import("../../src/renderer/sim/franchise/offerCooldown.mts");
  assert.ok(cooling(saved, d.clubs[0], target.id));
});

test("a sender recall can price out a pending offer without trapping the calendar", async () => {
  const { l, x, d } = await scenario();
  const { managedAdvance } = await import("../../src/renderer/sim/franchise/managedAdvance.mts");
  const { quickEngine } = await import("../../scripts/quick.mjs");
  l.phase = "Free agency";
  d.date = l.date = "2027-07-07";
  d.clubs = ["rid", l.user];
  d.players = [["p186"], ["p3"]];
  l.players.p178.status = "minors";
  assert.deepEqual(x.judge(l, d).problems, []);
  const n = x.callUp({ ...l, user: "rid" }, "p178");
  n.user = l.user;
  n.date = l.date = x.addDays(d.date, 6);
  const current = x.checkLeague(JSON.parse(JSON.stringify(n)));
  const offer = current.offers[0];
  assert.match(x.judge(current, offer).problems.join(" "), /RID would be .* over the cap/);
  assert.throws(() => x.reviewOffer(current, offer)(current, "accept"), /over the cap/);
  assert.equal(x.reviewOffer(current, offer)(current, "decline").offers.length, 0);
  assert.match((await managedAdvance(l, quickEngine, "week")).note, /answer a trade offer/);
  const mixed = structuredClone(current);
  mixed.offers.push({ ...offer, id: "other", players: [["p186"], ["p16"]] });
  assert.deepEqual(x.judge(mixed, mixed.offers[1]).problems, []);
  assert.match((await managedAdvance(mixed, quickEngine, "week")).note, /answer a trade offer/);
  const next = await managedAdvance(current, quickEngine, "week");
  assert.doesNotMatch(next.note, /answer a trade offer/);
  assert.ok(next.league.date > current.date);
  assert.equal(current.offers.length, 1);
  assert.ok(!next.league.offers.some((o) => o.id === offer.id));
  assert.equal(next.league.players.p3.clubId, l.user);
});
