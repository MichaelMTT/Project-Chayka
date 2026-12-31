const test = require("node:test");
const assert = require("node:assert/strict");
const base = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "pastTrades", "scouting", "season", "storage", "tradeTree"].map(
        (name) => import(base + name + ".mts"),
      ),
    )),
  );

const setup = (x) => {
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 26,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
  });
  const others = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  return { l, others };
};
const swap = (x, l, clubs, players, picks, terms) => {
  x.swap(l, { id: "test-deal", date: l.date, clubs, players, picks, terms });
  return l.pastTrades.at(-1);
};
const reload = (x, l) => x.checkLeague(JSON.parse(JSON.stringify(l)));
const link = (r, direction, assets) => ({
  id: r.id,
  date: r.date,
  clubs: r.clubs,
  direction,
  assets,
});

test("#288 groups linked picks and players through a draft and a later season", async () => {
  const x = await load();
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const {
    l: initial,
    others: [a, b, c],
  } = setup(x);
  let l = initial;
  const [player, namesake] = [a, c].map((id) => x.roster(l, id).find((p) => p.position === "C"));
  player.name = namesake.name = "Sam Jones";
  const pick = l.picks.find((p) => p.owner === a && p.year === l.season + 1 && p.round === 2);
  const root = swap(x, l, [l.user, a], [[], [player.id]], [[], [pick.id]]);
  const next = swap(x, l, [l.user, b], [[player.id], []], [[pick.id], []]);
  const unrelated = swap(x, l, [l.user, c], [[], [namesake.id]], [[], []]);
  assert.equal(next.date, root.date);
  const original = root.picks[1][0].label;
  const sent = next.picks[0][0].label;
  assert.deepEqual(x.tradeLinks(l, root), [
    link(next, "Later", ["Received Sam Jones", "Received " + original]),
  ]);
  assert.deepEqual(x.tradeLinks(l, next), [
    link(root, "Earlier", ["Sent Sam Jones", "Sent " + sent]),
  ]);
  assert.deepEqual(x.tradeLinks(l, unrelated), []);
  assert.deepEqual(x.tradeLinks({ ...l, user: b }, root), []);

  const dates = x.seasonDates(l.season);
  l.date = dates.draft;
  l.phase = "Draft";
  x.openDraft(l);
  l = x.runDraft(l, true);
  const chosen = l.draft.made.find((m) => m.pickId === pick.id);
  assert.equal(chosen.clubId, b);

  // Move through the season boundaries that file the selection and advance the year.
  l.date = x.addDays(dates.market, -1);
  l = (await x.advance(l, quickEngine, "day")).league;
  assert.equal(l.phase, "Free agency");
  l.date = x.addDays(dates.camp, -1);
  l = (await x.advance(l, quickEngine, "day")).league;
  assert.equal(l.season, initial.season + 1);

  const selected = l.players[chosen.playerId];
  const last = swap(x, l, [l.user, b], [[], [selected.id]], [[], []]);
  const filed = l.pastTrades.find((t) => t.id === next.id);
  assert.equal(filed.picks[0][0].taken.id, selected.id);
  const expected = [
    link(root, "Earlier", ["Sent Sam Jones", "Sent " + sent]),
    link(last, "Later", ["Sent " + sent + " → " + selected.name]),
  ];
  const snapshot = JSON.stringify(l);
  assert.deepEqual(x.tradeLinks(l, filed), expected);
  assert.deepEqual(x.tradeLinks(l, last), [link(filed, "Earlier", ["Received " + selected.name])]);
  assert.equal(JSON.stringify(l), snapshot);
  l = reload(x, l);
  assert.deepEqual(x.tradeLinks(l, filed), expected);
  assert.deepEqual(x.tradeLinks(l, root), [
    link(filed, "Later", ["Received Sam Jones", "Received " + original]),
  ]);
});

test("#288 follows saved reports across gaps and avoids ambiguous pick substitutions", async () => {
  const x = await load();
  const {
    l,
    others: [a, b],
  } = setup(x);
  const player = x.roster(l, a).find((p) => p.position === "C");
  const start = swap(x, l, [l.user, a], [[], [player.id]], [[], []]);
  const prior = l.picks.find((p) => p.owner === b && p.year === l.season + 1 && p.round === 1);
  const future = l.picks.find(
    (p) => p.original === b && p.year === prior.year + 1 && p.round === prior.round,
  );
  assert.ok(future);
  const withProtection = swap(x, l, [l.user, b], [[player.id], []], [[], [prior.id]], {
    [prior.id]: { kind: "lottery", subject: b, target: 5 },
  });
  const original = withProtection.picks[1][0];
  assert.equal(original.instead.id, future.id);
  x.swap(l, {
    id: "unrecorded",
    date: l.date,
    clubs: [b, a],
    players: [[player.id], []],
    picks: [[], []],
  });
  const returned = swap(x, l, [l.user, a], [[], [player.id]], [[], []]);
  assert.deepEqual(x.tradeLinks(l, returned), [
    link(withProtection, "Earlier", ["Received " + player.name]),
  ]);
  assert.deepEqual(x.tradeLinks(l, start), [
    link(withProtection, "Later", ["Received " + player.name]),
  ]);

  // Protection keeps the original. The saved conditional report now stores the replacement ID.
  l.draft = { order: [], made: [{ overall: 2, pickId: prior.id, clubId: b, playerId: player.id }] };
  x.settlePicks(l);
  assert.equal(original.id, future.id);
  assert.equal(original.instead, undefined);
  const futureTrade = swap(x, l, [l.user, b], [[], []], [[], [future.id]]);
  assert.deepEqual(x.tradeLinks(l, futureTrade), []);
  assert.deepEqual(x.tradeLinks({ ...l, pastTrades: undefined }, start), []);
});
test("#288 links a protected original while the saved report still distinguishes its fallback", async () => {
  const x = await load();
  const {
    l,
    others: [a, b],
  } = setup(x);
  const pick = l.picks.find((p) => p.owner === a && p.year === l.season + 1 && p.round === 1);
  const receipt = swap(x, l, [l.user, a], [[], []], [[], [pick.id]]);
  const protectedTrade = swap(x, l, [l.user, b], [[], []], [[pick.id], []], {
    [pick.id]: { kind: "lottery", subject: a, target: 5 },
  });
  assert.ok(protectedTrade.picks[0][0].instead);
  assert.deepEqual(x.tradeLinks(l, protectedTrade), [
    link(receipt, "Earlier", ["Sent " + protectedTrade.picks[0][0].label]),
  ]);
});
