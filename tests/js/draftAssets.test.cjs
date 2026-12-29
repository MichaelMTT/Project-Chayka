const test = require("node:test"),
  assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "season", "market", "conditions", "storage", "scouting", "upgrade"].map(
        (k) => import("../../src/renderer/sim/franchise/" + k + ".mts"),
      ),
    )),
    await import("../../scripts/quick.mjs"),
  );
const start = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 15 });
test("M44: five drafts reconcile with outstanding ownership, including summer", async () => {
  const x = await load();
  let l = start(x);
  const verify = () => {
    const first = l.season + (l.phase === "Free agency" ? 2 : 1);
    assert.deepEqual(
      [...new Set(l.picks.map((p) => p.year))],
      [first, first + 1, first + 2, first + 3],
    );
    assert.equal(new Set(l.picks.map((k) => k.id)).size, 4 * l.config.draftRounds * l.clubs.length);
    assert.equal(l.picks.length, new Set(l.picks.map((k) => k.id)).size);
    assert.ok(l.picks.every((k) => l.clubs.some((c) => c.id === k.owner)));
  };
  verify();
  const distant = l.picks.find(
    (p) => p.original === l.user && p.year === l.season + 4 && p.round === 1,
  );
  const foe = l.clubs.find((c) => c.id !== l.user).id;
  const deal = {
    id: "later",
    date: l.date,
    clubs: [l.user, foe],
    players: [[], []],
    picks: [[distant.id], []],
  };
  l = x.trade(l, deal, false);
  assert.equal(l.picks.find((p) => p.id === distant.id).owner, foe);
  const after = x.draftInventory(l, l.user).rows.find((r) => r.k.id === distant.id);
  assert.match(after.reason, /Held by/);
  assert.equal(x.draftInventory(l, foe).rows.find((r) => r.k.id === distant.id).reason, "");
  l = x.checkLeague(JSON.parse(JSON.stringify(l)));
  let summers = 0,
    drafts = 0;
  const seen = new Set();
  for (let i = 0; i < 250 && l.season < 2031; i++) {
    l = (
      await x.advance(l, x.quickEngine, l.phase === "Free agency" ? "week" : "month", (d) => {
        if (d.draft && !seen.has(d.season)) {
          const turns = x.turns(d);
          assert.equal(turns.length, d.clubs.length * d.config.draftRounds);
          for (const t of turns)
            assert.equal(t.clubId, d.picks.find((p) => p.id === t.pickId).owner);
          seen.add(d.season);
          drafts++;
        }
      })
    ).league;
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    else if (x.blocker(l)) l = x.assistantRoster(l);
    if (l.phase === "Free agency" && !seen.has("summer" + l.season)) {
      summers++;
      seen.add("summer" + l.season);
    }
    verify();
    const inventory = x.draftInventory(l, l.user);
    assert.deepEqual(inventory.years, [...new Set(l.picks.map((p) => p.year))]);
    const unlocked = inventory.rows.filter((r) => !r.reason).map((r) => r.k.id);
    assert.deepEqual(
      unlocked,
      l.picks.filter((k) => k.owner === l.user && !x.lockedPicks(l).has(k.id)).map((k) => k.id),
    );
  }
  assert.equal(l.season, 2031);
  assert.equal(summers, 5);
  assert.equal(drafts, 5);
});
test("M44: protected and promised picks explain their locks, used picks stay spent", async () => {
  const x = await load(),
    l = start(x);
  const mine = l.picks.filter((p) => p.original === l.user && p.round === 1);
  l.conditions = [{ pick: mine[1].id, otherwise: mine[2].id }];
  l.sheets = [{ picks: [mine[3].id] }];
  l.draft = { made: [{ pickId: mine[0].id }] };
  const reasons = x.pickLocks(l);
  assert.deepEqual([...x.lockedPicks(l)].sort(), mine.map((p) => p.id).sort());
  assert.match(reasons.get(mine[0].id), /used/i);
  assert.match(reasons.get(mine[1].id), /conditional/i);
  assert.match(reasons.get(mine[2].id), /protected/i);
  assert.match(reasons.get(mine[3].id), /offer sheet/i);
});
test("M44: earlier careers keep three drafts and existing ownership", async () => {
  const x = await load(),
    l = start(x);
  l.schema = 10;
  delete l.config.draftHorizon;
  l.picks = l.picks.filter((p) => p.year <= l.season + 3);
  const n = x.checkLeague(x.upgrade(l));
  assert.deepEqual(n.picks, l.picks);
  assert.equal(n.config.draftHorizon, undefined);
});

test("M44: a duplicate pick cannot be loaded and preset challenges keep their horizon", async () => {
  const x = await load(),
    l = start(x);
  l.picks.push({ ...l.picks[0] });
  assert.throws(() => x.checkLeague(l), /duplicated/);
  assert.equal(x.challengeConfig().draftHorizon, undefined);
});

test("offer candidates exclude promised, spent and other clubs' picks without reordering", async () => {
  const { unlockedPicks } = await import("../../src/renderer/sim/franchise/draftInventory.mts");
  const x = await load();
  const l = start(x);
  const own = l.picks.filter((p) => p.owner === l.user);
  l.conditions = [{ pick: own[0].id, otherwise: own[2].id }];
  l.sheets = [{ picks: [own[3].id] }];
  l.draft = { made: [{ pickId: own[4].id }] };
  assert.deepEqual(unlockedPicks(l, l.user), [own[1], ...own.slice(5)]);
  assert.deepEqual([...x.lockedPicks(l)], [own[0].id, own[2].id, own[3].id, own[4].id]);
});
