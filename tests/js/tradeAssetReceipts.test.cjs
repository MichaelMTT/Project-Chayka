const test = require("node:test");
const assert = require("node:assert/strict");
const base = "../../src/renderer/sim/franchise/";

async function load() {
  return Object.assign(
    {},
    ...(await Promise.all(
      [
        "conditions",
        "core",
        "create",
        "lines",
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
    { id: original.id, terms, fallbackId: fallback.id, conditionId: next.conditions[0].id },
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

test("conditional games and points record actual qualifying usage, award or retention, with legacy provenance left open", async () => {
  const x = await load();
  const { l: initial, a, b, roundtrip, pick } = setup(x);
  const subject = x.clubOf(initial, a).lines.forwards[0][0];
  const won = pick(a, 4),
    kept = pick(a, 5);
  const games = { kind: "games", subject, target: 1 };
  const points = { kind: "points", subject, target: 1000 };
  const deal = {
    id: "qa-usage",
    date: initial.date,
    clubs: [a, b],
    players: [[], []],
    picks: [[won.id, kept.id], []],
    terms: { [won.id]: games, [kept.id]: points },
  };
  assert.deepEqual(x.judge(initial, deal).problems, []);
  let l = x.trade(initial, deal, false);
  const conditions = Object.fromEntries(l.conditions.map((c) => [c.pick, c.id]));
  const exchange = l.moves.find((row) => row.asset?.kind === "Trade");
  assert.deepEqual(
    exchange.asset.sides[0].picks.map((p) => p.conditionId),
    [conditions[won.id], conditions[kept.id]],
  );

  // Simulate a genuine older save whose pending conditions predate structured trade receipts.
  delete exchange.asset;
  l = roundtrip(l);
  assert.equal(x.trackedDraftPicks(l).size, 0);
  const game = l.schedule.find((g) => g.home === a || g.away === a);
  l.date = game.date;
  const matchSetup = x.setupFor(l, game);
  x.recordGame(l, game, await x.quickEngine.result(matchSetup), matchSetup);
  const line = l.stats[subject];
  assert.equal(line.gp, 1);
  l.date = x.seasonDates(l.season).close;
  const count = l.moves.length;
  x.settleConditions(l, "season");
  assert.equal(l.moves.length, count + 2);
  assert.equal(l.conditions.length, 0);
  assert.equal(l.picks.find((k) => k.id === won.id).owner, b);
  assert.equal(l.picks.find((k) => k.id === kept.id).owner, a);
  const settled = (id) => l.moves.find((r) => r.asset?.conditionId === id);
  assert.deepEqual(settled(conditions[won.id]).asset, {
    kind: "Conditional pick",
    conditionId: conditions[won.id],
    pickId: won.id,
    terms: games,
    season: l.season,
    stage: "season",
    observed: line.gp,
    conditionMet: true,
    protection: null,
    originalOwnerId: b,
    award: { pickId: won.id, clubId: b },
  });
  assert.deepEqual(settled(conditions[kept.id]).asset, {
    kind: "Conditional pick",
    conditionId: conditions[kept.id],
    pickId: kept.id,
    terms: points,
    season: l.season,
    stage: "season",
    observed: line.g + line.a,
    conditionMet: false,
    protection: null,
    originalOwnerId: a,
  });
  assert.deepEqual([...x.trackedDraftPicks(l)].sort(), [won.id, kept.id].sort());
  x.settleConditions(l, "draft");
  assert.equal(l.moves.length, count + 2);

  const prior = roundtrip(l);
  for (const r of prior.moves) if (r.kind === "Conditional pick") delete r.asset;
  assert.equal(
    x.trackedDraftPicks(roundtrip(prior)).size,
    0,
    "legacy text is never parsed as evidence",
  );

  const before = settled(conditions[won.id]);
  for (let i = 0; i < 605; i++) x.logMove(l, "Club", "Administrative receipt " + i, a);
  l = roundtrip(l);
  assert.deepEqual(
    l.earlierMoves.find((r) => r.asset?.conditionId === conditions[won.id]),
    before,
  );
  l.date = x.seasonDates(l.season).draft;
  l.phase = "Draft";
  x.openDraft(l);
  l = x.runDraft(l, true);
  for (const [key, owner] of [
    [won.id, b],
    [kept.id, a],
  ]) {
    const taken = l.draft.made.find((m) => m.pickId === key);
    const receipt = l.moves.find((m) => m.asset?.kind === "Draft" && m.asset.pickId === key);
    assert.deepEqual(receipt.clubs, [owner]);
    assert.equal(receipt.asset.playerId, taken.playerId);
  }
});

test("lottery settlements record both protection branches, including the exact exercised fallback", async () => {
  const x = await load();
  const { l: initial, roundtrip } = setup(x);
  const forecast = structuredClone(initial);
  forecast.date = x.seasonDates(forecast.season).draft;
  x.openDraft(forecast);
  const a = forecast.draft.order[0],
    c = forecast.draft.order.at(-1);
  const b = initial.clubs.find((c1) => c1.id !== a && c1.id !== c && c1.id !== initial.user).id;
  let l = initial;
  const pairs = [];
  for (const from of [a, c]) {
    const k = l.picks.find((p) => p.owner === from && p.round === 1 && p.year === l.season + 1);
    const fallback = l.picks.find(
      (p) => p.owner === from && p.round === 1 && p.year === l.season + 2,
    );
    const terms = { kind: "lottery", subject: from, target: 2 };
    const deal = {
      id: "qa-lottery-" + from,
      date: l.date,
      clubs: [from, b],
      players: [[], []],
      picks: [[k.id], []],
      terms: { [k.id]: terms },
    };
    assert.deepEqual(x.judge(l, deal).problems, []);
    l = x.trade(l, deal, false);
    const condition = l.conditions.find((c) => c.pick === k.id);
    assert.equal(
      l.moves.find((r) => r.asset?.kind === "Trade").asset.sides[0].picks[0].conditionId,
      condition.id,
    );
    pairs.push({ from, k, fallback, terms, condition });
  }
  l = roundtrip(l);
  l.date = forecast.date;
  l.phase = "Draft";
  x.openDraft(l);
  assert.deepEqual(l.draft.order, forecast.draft.order);
  assert.equal(l.conditions.length, 0);
  const read = (conditionId) => l.moves.find((r) => r.asset?.conditionId === conditionId).asset;
  for (const { from, k, fallback, terms, condition } of pairs) {
    const observed = l.draft.order.indexOf(from) + 1;
    const originalMoves = observed > terms.target;
    const moved = originalMoves ? k : fallback;
    assert.deepEqual(read(condition.id), {
      kind: "Conditional pick",
      conditionId: condition.id,
      pickId: k.id,
      fallbackId: fallback.id,
      terms,
      season: l.season,
      stage: "draft",
      observed,
      conditionMet: originalMoves,
      protection: originalMoves ? "cleared" : "exercised",
      originalOwnerId: originalMoves ? b : from,
      award: { pickId: moved.id, clubId: b },
    });
    assert.equal(l.picks.find((p) => p.id === moved.id).owner, b);
    assert.equal(l.picks.find((p) => p.id === (originalMoves ? fallback.id : k.id)).owner, from);
  }
  const good = roundtrip(l);
  const broken = structuredClone(good);
  broken.moves.find((r) => r.asset?.kind === "Conditional pick").asset.award.clubId = a;
  assert.throws(() => roundtrip(broken), /invalid transaction history/i);
});

test("the playoff calendar records qualification without inferring it from the receipt text", async () => {
  const x = await load();
  const { l: initial, a, b, roundtrip, pick } = setup(x);
  const preview = structuredClone(initial);
  preview.date = x.seasonDates(preview.season).playoffs;
  x.openPlayoffs(preview);
  const qualified = preview.series[0].clubs[0];
  const missed = preview.clubs.find((c) => !preview.series.some((s) => s.clubs.includes(c.id))).id;
  const won = pick(a, 4),
    kept = pick(a, 5);
  const offer = {
    id: "qa-playoffs",
    date: initial.date,
    clubs: [a, b],
    players: [[], []],
    picks: [[won.id, kept.id], []],
    terms: {
      [won.id]: { kind: "playoffs", subject: qualified, target: 1 },
      [kept.id]: { kind: "playoffs", subject: missed, target: 1 },
    },
  };
  assert.deepEqual(x.judge(initial, offer).problems, []);
  let l = x.trade(initial, offer, false);
  l.date = preview.date;
  x.openPlayoffs(l);
  l = roundtrip(l);
  const asset = (k) =>
    l.moves.find((r) => r.asset?.kind === "Conditional pick" && r.asset.pickId === k.id).asset;
  assert.equal(asset(won).stage, "playoffs");
  assert.equal(asset(won).observed, 1);
  assert.deepEqual(asset(won).award, { pickId: won.id, clubId: b });
  assert.equal(asset(kept).stage, "playoffs");
  assert.equal(asset(kept).observed, 0);
  assert.equal(asset(kept).originalOwnerId, a);
  assert.equal(asset(kept).award, undefined);
});
