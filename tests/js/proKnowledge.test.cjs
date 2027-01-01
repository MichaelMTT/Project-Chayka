const test = require("node:test");
const assert = require("node:assert/strict");

async function setup() {
  const root = "../../src/renderer/sim/franchise/";
  const [{ proKnowledge }, { createLeague, defaultConfig }, { affiliateView }] = await Promise.all(
    ["proKnowledge", "create", "affiliate"].map((name) => import(root + name + ".mts")),
  );
  const league = createLeague({
    ...defaultConfig(),
    seed: 77,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
  });
  league.date = "2027-01-10";
  const own = Object.values(league.players).find(
    (p) => p.clubId === league.user && p.status === "club",
  );
  const player = Object.values(league.players).find(
    (p) => p.clubId && p.clubId !== league.user && p.status === "club" && p.position === "C",
  );
  const opponent = league.clubs.find((c) => c.id !== league.user && c.id !== player.clubId).id;
  const line = (changes = {}) => ({
    season: league.season,
    playoffs: false,
    clubId: player.clubId,
    gp: 24,
    toi: 24 * 16 * 60,
    g: 6,
    a: 10,
    sa: 0,
    ga: 0,
    ...changes,
  });
  return { league, player, own, opponent, line, proKnowledge, affiliateView };
}

test("outside reports do not read hidden attributes or reveal them through the midpoint", async () => {
  const { league, player, line, proKnowledge } = await setup();
  league.stats[player.id] = line();
  const first = proKnowledge(league, player);
  assert.ok(first.range);
  const untouched = JSON.stringify(league);
  assert.deepEqual(proKnowledge(league, player), first);
  assert.equal(JSON.stringify(league), untouched);
  const privateFields = { ...player };
  for (const key of ["ratings", "potential", "abilities", "marks", "contract"])
    Object.defineProperty(privateFields, key, {
      get() {
        throw Error("read " + key);
      },
    });
  const alternate = { ...league, players: { ...league.players, [player.id]: privateFields } };
  assert.deepEqual(proKnowledge(alternate, privateFields), first);
  assert.equal(first.peak, "?");
  assert.ok(first.range[1] - first.range[0] >= 10);
});

test("amateurs and own contracted players have no outside pro view; sparse and non-NHL evidence remains unknown", async () => {
  const { league, player, own, opponent, line, proKnowledge, affiliateView } = await setup();
  assert.equal(proKnowledge(league, own), null);
  assert.equal(proKnowledge(league, player, player.clubId), null);
  assert.equal(proKnowledge(league, own, opponent).midpoint, null);
  for (const status of ["pool", "rights"]) {
    const copy = {
      ...player,
      status,
      contract: null,
      firstDeal: undefined,
      career: [],
      minors: [],
      totals: undefined,
    };
    const view = { ...league, players: { ...league.players, [player.id]: copy } };
    assert.equal(proKnowledge(view, copy), null);
  }
  league.stats[player.id] = line({ gp: 4, toi: 2400, g: 9, a: 12 });
  league.affiliate.stats[player.id] = line({ gp: 28, toi: 28 * 1200, g: 27, a: 35 });
  league.playoffStats[player.id] = line({ playoffs: true });
  player.career = [
    line({ season: league.season - 3 }),
    line({ season: league.season - 1, playoffs: true }),
  ];
  assert.deepEqual(proKnowledge(league, player), {
    label: "?",
    peak: "?",
    confidence: "Low",
    date: null,
    midpoint: null,
    range: null,
  });
  assert.deepEqual(proKnowledge(affiliateView(league), player), proKnowledge(league, player));
  player.career.push(line({ season: league.season - 1 }));
  assert.ok(proKnowledge(league, player).range, "a recent regular-season record counts");
});

test("public position, deployment and production inform estimates; goalie results use shots and saves", async () => {
  const { league, player, line, proKnowledge } = await setup();
  league.stats[player.id] = line({ toi: 24 * 11 * 60, g: 3, a: 5 });
  const depth = proKnowledge(league, player);
  league.stats[player.id] = line({ toi: 24 * 21 * 60, g: 16, a: 19 });
  const strong = proKnowledge(league, player);
  assert.ok(strong.midpoint - depth.midpoint >= 8);
  assert.equal(strong.range[1] - strong.range[0], depth.range[1] - depth.range[0]);
  league.stats[player.id] = line({ toi: 24 * 15 * 60, g: 1, a: 1 });
  const forward = proKnowledge(league, player);
  player.position = "RD";
  assert.notEqual(proKnowledge(league, player).midpoint, forward.midpoint);
  player.position = "G";
  assert.equal(proKnowledge(league, player).midpoint, null, "need shot evidence for a goalie");
  league.stats[player.id] = line({ toi: 24 * 58 * 60, sa: 700, ga: 80, g: 0, a: 0 });
  const weak = proKnowledge(league, player);
  league.stats[player.id].ga = 52;
  const good = proKnowledge(league, player);
  assert.ok(good.midpoint > weak.midpoint);
  league.stats[player.id].g = 60;
  assert.deepEqual(proKnowledge(league, player), good);
  league.stats[player.id].ga = 701;
  assert.equal(proKnowledge(league, player).range, null);
});

test("only fresh, credible, club-specific review metadata narrows the public range", async () => {
  const { league, player, opponent, line, proKnowledge } = await setup();
  league.stats[player.id] = line();
  const publicView = proKnowledge(league, player);
  const received = ["2027-01-06", "2027-01-06", 97, 98, 74, 2, 85, 65];
  league.scouting.views = { [player.id]: { ["pro:" + league.user]: received } };
  const informed = proKnowledge(league, player);
  assert.equal(informed.date, received[0]);
  assert.equal(informed.midpoint, publicView.midpoint);
  assert.equal(informed.peak, "?");
  assert.equal(informed.confidence, "Moderate");
  assert.ok(informed.range[0] > publicView.range[0] && informed.range[1] < publicView.range[1]);
  assert.deepEqual(proKnowledge(league, player, opponent), publicView);
  assert.deepEqual(proKnowledge(JSON.parse(JSON.stringify(league)), player), informed);
  for (const index of [2, 3, 4]) {
    Object.defineProperty(received, index, {
      get() {
        throw Error("read private report slot " + index);
      },
    });
  }
  assert.deepEqual(proKnowledge(league, player), informed);
  for (const invalid of [
    ["2026-08-12", "2026-08-12", 97, 98, 74, 2, 85, 65],
    ["2027-01-11", "2027-01-10", 97, 98, 74, 2, 85, 65],
    ["2027-01-06", "2027-02-31", 97, 98, 74, 2, 85, 65],
    ["2027-01-06", "2027-01-06", 97, 98, 74, 2, 85, 90],
    ["2027-01-06", "2027-01-06", 97, 98, 74, 2, 85, 40],
  ]) {
    league.scouting.views[player.id]["pro:" + league.user] = invalid;
    assert.deepEqual(proKnowledge(league, player), publicView);
  }
});

test("Fixed professional evidence gives identical public market comparisons and search order", async () => {
  const { league, player, own, line, proKnowledge } = await setup();
  const { displayedMarket } = await import("../../src/renderer/sim/franchise/market.mts");
  const { byVisibleOverall } = await import("../../src/renderer/sim/franchise/viewerKnowledge.mts");
  assert.equal(displayedMarket(league, player), null);
  league.stats[player.id] = line({ gp: 32, toi: 32 * 18 * 60, g: 13, a: 16 });
  const key = "pro:" + league.user;
  const saved = ["2027-01-06", "2027-01-06", 99, 99, 0, 1, 45, 60];
  league.scouting.views = { [player.id]: { [key]: saved } };
  const before = proKnowledge(league, player);
  saved[6] = 90;
  const after = proKnowledge(league, player);
  assert.ok(after.range[0] > before.range[0]);
  assert.equal(after.midpoint, before.midpoint);
  function compare(grade) {
    for (const k in player.ratings) player.ratings[k] = grade;
    player.potential = grade;
    return [
      displayedMarket(league, player),
      byVisibleOverall(league, player, own),
      proKnowledge(league, player),
    ];
  }
  const sample = compare(40);
  assert.ok(Number.isFinite(sample[0]));
  assert.deepEqual(compare(99), sample);
});

test("Outside unit strength uses only public samples and reports missing coverage", async () => {
  const { league, player, line } = await setup();
  const { publicUnits } = await import("../../src/renderer/sim/franchise/proKnowledge.mts");
  const view = () => publicUnits(league, player.clubId);
  assert.ok(view().every((u) => u.label === "?"));
  league.stats[player.id] = line({ gp: 24, toi: 24 * 16 * 60, g: 10, a: 14 });
  const prior = view();
  assert.equal(prior[0].count, 1);
  assert.notEqual(prior[0].label, "?");
  for (const p of Object.values(league.players).filter((p) => p.clubId === player.clubId))
    for (const k in p.ratings) p.ratings[k] = 99;
  assert.deepEqual(view(), prior);
});

test("pro ranges narrow with public samples and temper short scoring or save streaks", async () => {
  const { league, player, line, proKnowledge } = await setup();
  const games = (gp) => line({ gp, toi: gp * 16 * 60, g: gp / 2, a: 0 });
  league.stats[player.id] = games(4);
  assert.equal(proKnowledge(league, player).range, null);
  league.stats[player.id] = games(8);
  const early = proKnowledge(league, player);
  league.stats[player.id] = games(20);
  const regular = proKnowledge(league, player);
  assert.equal(early.midpoint, regular.midpoint);
  assert.ok(regular.range[1] - regular.range[0] < early.range[1] - early.range[0]);
  league.stats[player.id] = { ...games(8), g: 24 };
  const streak = proKnowledge(league, player);
  assert.ok(streak.midpoint > early.midpoint && streak.midpoint - early.midpoint <= 6);
  league.stats[player.id].toi = 8 * 24 * 60;
  const top = proKnowledge(league, player);
  assert.ok(top.range[1] <= 99 && top.range[1] - top.range[0] >= 10);
  player.position = "G";
  league.stats[player.id] = line({ gp: 8, toi: 8 * 58 * 60, sa: 120, ga: 2 });
  assert.equal(proKnowledge(league, player).range, null, "limited shots stay unknown");
  league.stats[player.id] = line({ gp: 8, toi: 8 * 58 * 60, sa: 240, ga: 24 });
  const average = proKnowledge(league, player);
  league.stats[player.id].ga = 5;
  const hot = proKnowledge(league, player);
  assert.ok(hot.midpoint > average.midpoint && hot.midpoint - average.midpoint <= 6);
});

test("Opening evidence follows an imported identity, expires and never duplicates saved NHL history", async () => {
  const { league: l, player: p, proKnowledge: view, line } = await setup();
  Object.assign(p, { real: true, name: "Connor McDavid", birth: "1997-01-13", career: [] });
  const grade = () => view(l, p).label;
  assert.equal(grade(), "?");
  l.source = { kind: "import" };
  const before = JSON.stringify(l);
  assert.equal(grade(), "83–99");
  assert.equal(JSON.stringify(l), before);
  const copy = JSON.parse(before);
  assert.deepEqual(view(copy, copy.players[p.id]), view(l, p));
  p.potential = 50;
  p.ratings = {};
  assert.equal(grade(), "83–99");
  p.birth = "1997-01-14";
  assert.equal(grade(), "?");
  p.birth = "1997-01-13";
  p.real = false;
  assert.equal(grade(), "?");
  p.real = true;
  p.career = [line({ season: 2025, gp: 1, toi: 900 })];
  assert.equal(grade(), "?");
  p.career = [];
  l.season = 2028;
  assert.equal(grade(), "?");
});

test("Trade proposal point suggestions use visible production only", async () => {
  const { league: l, player: p, line } = await setup();
  const { termChoices } = await import("../../src/renderer/sim/franchise/conditions.mts");
  const k = l.picks.find((k) => k.owner === l.user && k.year > l.season && k.round === 3);
  const options = () => termChoices(l, k, l.user, p.clubId, [p.id]);
  const target = () => options().find((t) => t.kind === "points")?.target;
  delete l.stats[p.id];
  assert.equal(target(), undefined);
  l.stats[p.id] = line({ gp: 7 });
  assert.equal(target(), undefined);
  l.stats[p.id] = line({ gp: 24, g: 7, a: 11 });
  const shown = options();
  assert.equal(target(), 20);
  Object.defineProperty(p, "ratings", {
    get() {
      throw Error("private quality read");
    },
  });
  assert.deepEqual(options(), shown);
});

test("Public trade block membership, order and rationale ignore private grades", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { publicTradeBlock } = await import("../../src/renderer/sim/franchise/market.mts");
  const l = createLeague({ ...defaultConfig(), seed: 77 });
  const board = (league) => publicTradeBlock(league).map(({ p, reason }) => [p.id, reason]);
  for (const clubIdentity of [true, false]) {
    l.config.clubIdentity = clubIdentity;
    for (const withGames of [false, true]) {
      const copy = structuredClone(l);
      for (const p of Object.values(copy.players).filter(
        (p) => p.status === "club" && p.clubId !== copy.user,
      )) {
        if (withGames)
          copy.stats[p.id] = {
            season: copy.season,
            playoffs: false,
            gp: 24,
            toi: 24 * 60 * (p.position === "G" ? 56 : 16),
            g: 6,
            a: 10,
            sa: 650,
            ga: 65,
          };
      }
      const expected = board(copy);
      assert.ok(expected.length);
      for (const p of Object.values(copy.players).filter(
        (p) => p.status === "club" && p.clubId !== copy.user,
      )) {
        for (const key of Object.keys(p.ratings)) p.ratings[key] = 96;
        p.potential = 99;
      }
      assert.deepEqual(board(copy), expected);
    }
  }
});

test("A projected trade target still generates the same actual shopped rumor", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { roster } = await import("../../src/renderer/sim/franchise/core.mts");
  const { whisper, isShopped } = await import("../../src/renderer/sim/franchise/rumors.mts");
  const { tradeBlock, publicTradeBlock, playerValue } =
    await import("../../src/renderer/sim/franchise/market.mts");
  const l = createLeague({ ...defaultConfig(), seed: 3, clubs: 8, games: 28, playoffClubs: 4 });
  l.phase = "Draft";
  l.config.nhlRules = true;
  l.config.clubIdentity = true;
  l.date = "2027-06-07";
  const team = l.clubs.find((c) => c.id !== l.user);
  team.plan = "Rebuilding";
  team.lines = null;
  const p = roster(l, team.id).find((q) => q.position === "RW");
  for (const q of Object.values(l.players)) {
    for (const k of Object.keys(q.ratings)) q.ratings[k] = 62;
    if (q.contract) q.contract = { salary: 900000, years: 3 };
  }
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 92;
  p.birth = "1995-10-07";
  p.contract = { salary: 2500000, years: 1 };
  l.stats[p.id] = {
    season: l.season,
    playoffs: false,
    clubId: team.id,
    gp: 18,
    toi: 18 * 18 * 60,
    g: 9,
    a: 12,
  };
  const price = playerValue(l, p, team.id),
    rng = l.rng;
  assert.ok(publicTradeBlock(l).some((r) => r.p.id === p.id));
  assert.ok(!tradeBlock(l).some((r) => r.p.id === p.id));
  whisper(l);
  assert.ok(isShopped(l, p));
  assert.ok(playerValue(l, p, team.id) < price);
  assert.equal(l.rng, rng);
});
