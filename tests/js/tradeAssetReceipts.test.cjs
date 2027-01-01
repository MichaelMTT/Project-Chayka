const test = require("node:test");
const assert = require("node:assert/strict");
const base = "../../src/renderer/sim/franchise/";

async function load() {
  return Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "market",
        "playerTransactions",
        "scouting",
        "season",
        "storage",
        "transactions",
        "upgrade",
      ].map((name) => import(base + name + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
}

function setup(x) {
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 288,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
    floor: 0,
    cap: 200e6,
  });
  const [a, b, c] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  const roundtrip = (l) => x.checkLeague(x.upgrade(JSON.parse(JSON.stringify(l))));
  const pick = (owner, round, year = l.season + 1) =>
    l.picks.find((k) => k.owner === owner && k.round === round && k.year === year);
  return { l, a, b, c, roundtrip, pick };
}

test("CPU player and late pick receipts survive two legal exchanges, archive, draft and July rollover", async () => {
  const x = await load();
  let { l, a, b, c, roundtrip, pick } = setup(x);
  const player = (club) => x.roster(l, club).find((p) => p.position === "LW" && p.contract);
  const sent = player(a),
    returned = player(b),
    first = pick(a, 4),
    price = pick(c, 5);
  const exchange = {
    id: "qa-first",
    date: l.date,
    clubs: [a, b],
    players: [[sent.id], [returned.id]],
    picks: [[first.id], []],
    retain: { [sent.id]: 0.25 },
  };
  assert.deepEqual(x.judge(l, exchange).problems, []);
  l = x.trade(l, exchange, false);
  const firstReceipt = l.moves.find((row) => row.kind === "Trade");
  assert.deepEqual(firstReceipt.asset, {
    kind: "Trade",
    sides: [
      { players: [{ id: sent.id, retainedShare: 0.25 }], picks: [{ id: first.id }] },
      { players: [{ id: returned.id }], picks: [] },
    ],
  });
  assert.equal(l.players[sent.id].clubId, b);
  assert.equal(l.picks.find((k) => k.id === first.id).owner, b);
  assert.equal(l.pastTrades, undefined, "the private user report stays separate");

  l.date = "2027-01-10";
  const second = {
    id: "qa-second",
    date: l.date,
    clubs: [b, c],
    players: [[], []],
    picks: [[first.id], [price.id]],
  };
  assert.deepEqual(x.judge(l, second).problems, []);
  l = x.trade(l, second, false);
  assert.equal(l.picks.find((k) => k.id === first.id).owner, c);
  assert.deepEqual(
    l.moves[0].asset.sides.map((s) => s.picks.map((k) => k.id)),
    [[first.id], [price.id]],
  );

  for (let i = 0; i < 605; i++) x.logMove(l, "Club", "Older receipt " + i, a);
  l = roundtrip(l);
  assert.deepEqual(l.earlierMoves.find((row) => row.kind === "Trade").asset, firstReceipt.asset);
  assert.equal(l.earlierMoves.filter((row) => row.kind === "Trade").length, 2);

  l.date = x.seasonDates(l.season).draft;
  l.phase = "Draft";
  x.openDraft(l);
  l = x.runDraft(l, true);
  const actual = l.draft.made.find((m) => m.pickId === first.id);
  assert.ok(actual);
  assert.equal(actual.clubId, c);
  const drafted = l.moves.find((row) => row.asset?.pickId === first.id);
  assert.deepEqual(drafted.asset, {
    kind: "Draft",
    pickId: first.id,
    playerId: actual.playerId,
    year: l.season + 1,
    round: first.round,
    overall: actual.overall,
  });
  assert.deepEqual(drafted.clubs, [c]);
  assert.equal(drafted.date, l.date);
  const recordCount = l.moves.filter((row) => row.kind === "Draft").length;
  assert.equal(recordCount, l.clubs.length + l.config.draftRounds - 1 + 2);
  assert.equal(
    x.playerTransactions(l, l.players[actual.playerId]).filter((row) => row.kind === "Draft")
      .length,
    1,
  );

  l.date = "2027-06-30";
  l = (await x.advance(l, x.quickEngine, "day")).league;
  l = roundtrip(l);
  assert.equal(l.draft, null);
  assert.ok(!l.picks.some((k) => k.id === first.id));
  assert.deepEqual(
    l.moves.find((row) => row.asset?.pickId === first.id),
    drafted,
  );
  assert.equal(l.moves.filter((row) => row.asset?.pickId === first.id).length, 1);
});

test("a protected-pick receipt carries the original promise and fallback without inventing an outcome", async () => {
  const x = await load();
  const { l, a, b, roundtrip, pick } = setup(x);
  const original = pick(a, 1);
  const fallback = pick(a, 1, l.season + 2);
  const terms = { kind: "lottery", subject: a, target: 2 };
  const deal = {
    id: "qa-protected",
    date: l.date,
    clubs: [a, b],
    players: [[], []],
    picks: [[original.id], []],
    terms: { [original.id]: terms },
  };
  assert.deepEqual(x.judge(l, deal).problems, []);
  const next = roundtrip(x.trade(l, deal, false));
  assert.deepEqual(next.moves[0].asset.sides[0].picks, [
    { id: original.id, terms, fallbackId: fallback.id },
  ]);
  assert.equal(next.picks.find((k) => k.id === original.id).owner, a);
  assert.equal(next.conditions[0].otherwise, fallback.id);
  assert.deepEqual([...x.trackedDraftPicks(next)], [original.id, fallback.id]);

  const legacy = structuredClone(next);
  delete legacy.moves[0].asset;
  assert.equal(x.trackedDraftPicks(roundtrip(legacy)).size, 0);
  const damaged = structuredClone(next);
  damaged.moves[0].asset.sides[0].picks[0].terms.target = -1;
  assert.throws(() => roundtrip(damaged), /history|transactions|moves/i);
});
