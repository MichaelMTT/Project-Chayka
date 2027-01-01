const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "scoutViews", "scouting", "season", "staffMarket", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    { quick: (await import("../../scripts/quick.mjs")).quickEngine },
  );

function setup(x, count = 3) {
  const l = x.createLeague({
    ...x.defaultConfig(),
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    seed: 26,
  });
  const [scout, peer] = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  const picks = x.prospects(l).slice(-count).reverse();
  l.scouting.list = picks.map((p) => p.id);
  for (const p of picks) {
    x.watch(l, p, peer.id, peer.rating, 100);
    l.scouting.knowledge[p.id] = 100;
  }
  return { l, scout, peer, picks };
}
const reopen = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));

test("a named scout uses one existing daily visit for the highest-listed independent second opinion", async () => {
  const x = await load();
  const {
    l,
    scout,
    peer,
    picks: [first, second],
  } = setup(x);
  const baseline = reopen(x, l);
  assert.equal(x.scoutSecondOpinions(baseline).scoutId, null);
  assert.equal(baseline.scouting.secondOpinionScout, undefined);
  x.scoutDay(baseline);
  assert.deepEqual(Object.keys(baseline.scouting.views[first.id]), [peer.id]);

  const opted = x.setScoutSecondOpinions(l, scout.id);
  assert.equal(x.setScoutSecondOpinions(opted, scout.id), opted);
  const roundTrip = reopen(x, opted);
  assert.equal(x.scoutSecondOpinions(roundTrip).nextPlayerId, first.id);
  x.scoutDay(roundTrip);
  assert.deepEqual(Object.keys(roundTrip.scouting.views[first.id]), [peer.id, scout.id]);
  assert.equal(roundTrip.scouting.views[first.id][scout.id][0], l.date);
  assert.equal(roundTrip.scouting.views[second.id][scout.id], undefined);
  assert.equal(x.report(roundTrip, roundTrip.players[first.id]).watched, l.date);
  assert.equal(roundTrip.rng, baseline.rng, "the delegated visit used an ordinary draw");
  assert.deepEqual(roundTrip.players, baseline.players);
  assert.deepEqual(roundTrip.news, baseline.news);
  assert.equal(roundTrip.serial, baseline.serial);
  assert.deepEqual(roundTrip.scouting.assigned, l.scouting.assigned);
  assert.deepEqual(x.scoutSecondOpinions(roundTrip).visits, [
    { date: l.date, scoutId: scout.id, playerId: first.id },
  ]);
});

test("real calendar advance batches activity and keeps completed reports after revocation and reload", async () => {
  const x = await load();
  const {
    l,
    scout,
    picks: [first, second, third],
  } = setup(x);
  const permitted = x.setScoutSecondOpinions(l, scout.id);
  const { league: firstDay } = await x.advance(permitted, x.quick, "day");
  assert.equal(firstDay.date, x.addDays(l.date, 1));
  assert.deepEqual(
    x.scoutSecondOpinions(firstDay).visits.map((v) => v.playerId),
    [first.id],
  );

  const retried = reopen(x, firstDay);
  x.scoutDay(retried);
  assert.equal(x.scoutSecondOpinions(retried).visits.length, 1);
  assert.equal(retried.scouting.views[second.id][scout.id], undefined);

  const { league: nextDay } = await x.advance(retried, x.quick, "day");
  assert.deepEqual(
    x.scoutSecondOpinions(nextDay).visits.map((v) => [v.date, v.playerId]),
    [
      [firstDay.date, first.id],
      [nextDay.date, second.id],
    ],
  );

  const denied = reopen(x, x.setScoutSecondOpinions(nextDay, null));
  assert.equal(x.setScoutSecondOpinions(denied, null), denied);
  const { league: later } = await x.advance(denied, x.quick, "day");
  assert.equal(x.scoutSecondOpinions(later).scoutId, null);
  assert.equal(x.scoutSecondOpinions(later).visits.length, 2);
  assert.deepEqual(
    later.scouting.views[first.id][scout.id],
    firstDay.scouting.views[first.id][scout.id],
  );
  assert.equal(later.scouting.views[third.id][scout.id], undefined);

  later.date = x.addDays(nextDay.date, 7);
  assert.deepEqual(x.scoutSecondOpinions(later).visits, []);
});

test("explicit assignments, unavailable scouts, other clubs and legacy scouting stay outside the permission", async () => {
  const x = await load();
  const {
    l,
    scout,
    peer,
    picks: [first],
  } = setup(x);
  const other = l.staff.find((s) => s.role === "Scout" && s.clubId && s.clubId !== l.user);
  const coach = l.staff.find((s) => s.role === "Head coach" && s.clubId === l.user);
  for (const s of [other, coach])
    assert.throws(() => x.setScoutSecondOpinions(l, s.id), /scout currently working for your club/);

  const permitted = x.setScoutSecondOpinions(l, scout.id);
  for (const where of ["Everywhere", "Shortlist", "Canada"]) {
    const manual = reopen(x, x.assignScout(permitted, scout.id, where));
    assert.equal(manual.scouting.assigned[scout.id], where);
    assert.equal(x.scoutSecondOpinions(manual).scoutId, null);
    assert.throws(
      () => x.setScoutSecondOpinions(manual, scout.id),
      /Clear this scout's manual assignment/,
    );
    const ordinary = x.assignScout(manual, scout.id, null);
    assert.equal(ordinary.scouting.assigned[scout.id], undefined);
    assert.equal(x.scoutSecondOpinions(ordinary).scoutId, null);
  }

  const dismissed = reopen(x, x.dismiss(permitted, scout.id));
  assert.equal(dismissed.scouting.secondOpinionScout, undefined);
  dismissed.staff.find((s) => s.id === scout.id).clubId = l.user;
  x.scoutDay(dismissed);
  assert.deepEqual(x.scoutSecondOpinions(dismissed).visits, []);
  assert.deepEqual(Object.keys(dismissed.scouting.views[first.id]), [peer.id]);

  const elsewhere = reopen(x, permitted);
  elsewhere.user = other.clubId;
  x.scoutDay(elsewhere);
  assert.equal(x.scoutSecondOpinions(elsewhere).scoutId, null);
  assert.deepEqual(x.scoutSecondOpinions(elsewhere).visits, []);

  const legacy = reopen(x, permitted);
  delete legacy.scouting.views;
  const original = reopen(x, x.setScoutSecondOpinions(legacy, null));
  assert.match(x.scoutSecondOpinions(legacy).reason, /next draft class/);
  x.scoutDay(legacy);
  x.scoutDay(original);
  assert.equal(legacy.scouting.views, undefined);
  assert.equal(legacy.rng, original.rng);
  assert.deepEqual(legacy.scouting.knowledge, original.scouting.knowledge);
});

test("a quiet day can use a delegated visit without an RNG draw, even when the GM switches scouts", async () => {
  const x = await load();
  const {
    l,
    scout,
    peer,
    picks: [first, second],
  } = setup(x, 2);
  delete l.scouting.views[second.id][peer.id];
  x.watch(l, second, scout.id, scout.rating, 100);
  for (const p of x.prospects(l)) l.scouting.knowledge[p.id] = 100;
  const permitted = x.setScoutSecondOpinions(l, scout.id);
  x.scoutDay(permitted);
  assert.equal(permitted.rng, l.rng);
  assert.deepEqual(Object.keys(permitted.scouting.views[first.id]), [peer.id, scout.id]);
  assert.equal(x.scoutSecondOpinions(permitted).visits.length, 1);
  const repeat = reopen(x, x.setScoutSecondOpinions(permitted, peer.id));
  assert.equal(x.scoutSecondOpinions(repeat).nextPlayerId, null);
  assert.match(x.scoutSecondOpinions(repeat).reason, /already used today/);
  x.scoutDay(repeat);
  assert.equal(repeat.rng, l.rng);
  assert.equal(x.scoutSecondOpinions(repeat).visits.length, 1);
  assert.equal(repeat.scouting.views[second.id][peer.id], undefined);
  repeat.date = x.addDays(repeat.date, 1);
  assert.equal(x.scoutSecondOpinions(repeat).nextPlayerId, second.id);
  x.scoutDay(repeat);
  assert.equal(x.scoutSecondOpinions(repeat).visits.length, 2);
  assert.equal(repeat.scouting.views[second.id][peer.id][0], repeat.date);
});

test("a continuing delegation retains at most seven days of activity in the save", async () => {
  const x = await load();
  const { l, scout, picks } = setup(x, 9);
  const permitted = x.setScoutSecondOpinions(l, scout.id);
  for (let i = 0; i < picks.length; i++) {
    permitted.date = x.addDays(l.date, i);
    x.scoutDay(permitted);
  }
  const activity = x.scoutSecondOpinions(reopen(x, permitted)).visits;
  assert.deepEqual(
    activity.map((v) => v.playerId),
    picks.slice(2).map((p) => p.id),
  );
  assert.equal(activity[0].date, x.addDays(l.date, 2));
  assert.equal(activity.at(-1).date, permitted.date);
});

test("malformed permission and activity cannot load as valid delegated decisions", async () => {
  const x = await load();
  const {
    l,
    scout,
    picks: [first],
  } = setup(x);
  const permitted = x.setScoutSecondOpinions(l, scout.id);
  x.scoutDay(permitted);
  const v = permitted.scouting.secondOpinionActivity.visits[0];
  for (const visits of [
    [null],
    [v, v],
    [{ ...v, date: x.addDays(l.date, 1) }],
    [{ date: l.date, scoutId: scout.id, playerId: "" }],
  ]) {
    const broken = { ...l.scouting, secondOpinionActivity: { clubId: l.user, visits } };
    assert.throws(
      () => reopen(x, { ...l, scouting: broken }),
      /Delegated scouting activity is damaged/,
    );
  }
  for (const secondOpinionScout of [
    null,
    { clubId: "other", scoutId: scout.id },
    { clubId: l.user },
  ])
    assert.throws(
      () => reopen(x, { ...l, scouting: { ...l.scouting, secondOpinionScout } }),
      /A scouting permission is damaged/,
    );
  assert.equal(x.scoutSecondOpinions(reopen(x, permitted)).visits[0].playerId, first.id);
});

test("a replacement scout needs a visit after hiring and preserves earlier observations", async () => {
  const x = await load();
  let { l } = setup(x);
  const original = l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
  for (const s of original) l = x.dismiss(l, s.id);
  const before = structuredClone(l.scouting.views);
  x.scoutDay(l);
  assert.deepEqual(l.scouting.views, before);
  const place = x.placesOf(l).get(l.user);
  const scout = l.staff.find(
    (s) =>
      !s.clubId &&
      s.role === "Scout" &&
      !s.former &&
      x.interest(s, l.user, place) === "Signs" &&
      !x.hindered(l, s, x.asks(s)),
  );
  assert.ok(scout);
  l = reopen(x, x.approach(l, scout.id, x.asks(scout)).league);
  assert.deepEqual(l.scouting.views, before);
  l = (await x.advance(l, x.quick, "day")).league;
  assert.ok(Object.values(l.scouting.views).some((v) => v[scout.id]?.[0] === l.date));
  for (const [id, views] of Object.entries(before))
    for (const [old, report] of Object.entries(views))
      assert.deepEqual(l.scouting.views[id][old], report);
});
