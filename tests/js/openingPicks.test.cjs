const test = require("node:test");
const assert = require("node:assert/strict");

async function setup() {
  const modules = [
    "create",
    "core",
    "opening2026",
    "openingPicks2026",
    "conditions",
    "draftInventory",
    "scouting",
    "season",
    "storage",
    "market",
  ];
  const x = Object.assign(
    {},
    ...(await Promise.all(
      modules.map((name) => import("../../src/renderer/sim/franchise/" + name + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
  const teams = new Map();
  for (const [id, { club, ...data }] of x.opening) {
    if (!teams.has(club)) teams.set(club, { look: { short: club }, players: [], current: [] });
    teams
      .get(club)
      .current.push({ ...data, name: id, birth: id.slice(-10), number: 10, nation: "CAN" });
  }
  const config = { ...x.defaultConfig(), seed: 26 };
  const league = x.createLeague(config, undefined, [...teams.values()]);
  return { x, league, config };
}

function pick(league, year, round, original) {
  const club = league.clubs.find((c) => c.short === original);
  return league.picks.find((k) => k.year === year && k.round === round && k.original === club.id);
}

test("M51 opening pick transfers and protections apply only to new supplied careers", async () => {
  const { x, league, config } = await setup();
  const saved = x.checkLeague(JSON.parse(JSON.stringify(league)));
  assert.equal(saved.picks.length, 896);
  assert.equal(new Set(saved.picks.map((k) => k.id)).size, 896);
  for (const [year, round, original, owner, date] of x.openingPickTransfers) {
    assert.match(date, /^\d{4}-\d\d-\d\d$/);
    assert.ok(date <= "2026-12-27");
    assert.equal(x.clubOf(saved, pick(saved, year, round, original).owner).short, owner);
  }
  assert.equal(
    saved.picks.filter((k) => k.owner !== k.original && !k.openingHold).length,
    x.openingPickTransfers.length,
  );
  const promised = saved.conditions.flatMap((c) => [c.pick, c.otherwise]);
  const locked = x.lockedPicks(saved);
  assert.equal(saved.conditions.length, x.openingPickProtections.length);
  assert.equal(new Set(promised).size, promised.length);
  assert.ok(promised.every((id) => locked.has(id)));
  const generated = x.createLeague(config);
  assert.ok(generated.picks.every((k) => k.owner === k.original));
  const prior = {
    ...saved,
    schema: 13,
    picks: saved.picks.map(({ openingHold, ...k }) => ({ ...k, owner: k.original })),
    conditions: [],
  };
  assert.deepEqual(x.checkLeague(prior).picks, prior.picks);
  assert.deepEqual(x.checkLeague(prior).conditions, []);
});

test("M51 only one protected pick conveys and acquired picks award signing rights", async () => {
  const { x, league } = await setup();
  const mtl = pick(league, 2027, 1, "MTL");
  const next = pick(league, 2028, 1, "MTL");
  const det = league.clubs.find((c) => c.short === "DET").id;
  assert.equal(pick(league, 2027, 2, "MTL").owner, det);
  for (const protectedPick of [false, true]) {
    const l = structuredClone(league);
    const order = l.clubs.map((c) => c.id).filter((id) => id !== mtl.original);
    order.splice(protectedPick ? 9 : 10, 0, mtl.original);
    l.phase = "Draft";
    l.draft = { order, made: [] };
    x.settleConditions(l, "draft");
    assert.equal(pick(l, 2027, 1, "MTL").owner, protectedPick ? mtl.original : det);
    assert.equal(pick(l, 2028, 1, "MTL").owner, protectedPick ? det : next.original);
    assert.ok(!x.lockedPicks(l).has(next.id));
    const turns = x.turns(l);
    const selection = turns.find((t) => t.pickId === pick(l, 2027, 2, "MTL").id);
    assert.equal(selection.clubId, det);
    const drafted = x.runDraft(l, true);
    const playerId = drafted.draft.made.find((p) => p.pickId === selection.pickId).playerId;
    assert.equal(drafted.players[playerId].clubId, det);
    assert.equal(drafted.players[playerId].status, "rights");
  }
});

test("M51 the deferred Rangers first is reserved when 2031 enters the horizon", async () => {
  const { x, league } = await setup();
  const k = pick(league, 2030, 1, "NYR");
  const condition = league.conditions.find((c) => c.pick === k.id);
  assert.equal(x.clubOf(league, condition.to).short, "VAN");
  assert.ok(x.lockedPicks(league).has(condition.otherwise));
  league.phase = "Draft";
  league.date = "2027-06-30";
  const { league: rolled } = await x.advance(league, x.quickEngine, "day");
  assert.equal(rolled.phase, "Free agency");
  const fallback = pick(rolled, 2031, 1, "NYR");
  assert.equal(fallback.id, condition.otherwise);
  assert.ok(x.lockedPicks(rolled).has(fallback.id));
  assert.equal(rolled.picks.length, 896);
});

test("M51 unresolved opening claims stay locked after reload and the last verified holder drafts", async () => {
  const { x, league } = await setup();
  const leagueSave = JSON.parse(JSON.stringify(league));
  const saved = x.checkLeague(leagueSave);
  assert.deepEqual(x.checkLeague(saved), saved);
  assert.equal(saved.picks.filter((k) => k.openingHold).length, x.openingPickHolds.length);
  for (const [year, round, original, owner, date] of x.openingPickHolds) {
    const k = pick(saved, year, round, original);
    assert.match(date, /^\d{4}-\d\d-\d\d$/);
    assert.ok(date <= "2026-12-27");
    assert.equal(x.clubOf(saved, k.owner).short, owner);
    assert.equal(k.openingHold, true);
    assert.ok(!saved.conditions.some((c) => c.pick === k.id || c.otherwise === k.id));
    assert.equal(x.pickLocks(saved).get(k.id), x.openingHoldNote);
    assert.ok(!x.unlockedPicks(saved, k.owner).some((p) => p.id === k.id));
  }
  const k = pick(saved, 2027, 3, "TOR");
  const owner = saved.clubs.find((c) => c.short === "UT").id;
  const other = saved.clubs.find((c) => c.id !== owner).id;
  saved.user = owner;
  const verdict = x.judge(saved, {
    id: "held-opening-pick",
    date: saved.date,
    clubs: [owner, other],
    players: [[], []],
    picks: [[k.id], []],
  });
  assert.equal(verdict.ok, false);
  assert.match(verdict.problems.join(" "), /promised|locked|condition/i);
  saved.phase = "Draft";
  saved.draft = { order: saved.clubs.map((c) => c.id), made: [] };
  const drafted = x.runDraft(saved, true);
  const made = drafted.draft.made.find((p) => p.pickId === k.id);
  assert.equal(drafted.players[made.playerId].clubId, owner);
  const damaged = structuredClone(leagueSave);
  damaged.picks.find((p) => p.id === k.id).openingHold = "yes";
  assert.throws(() => x.checkLeague(damaged), /hold is damaged/);
});
