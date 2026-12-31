const test = require("node:test"),
  assert = require("node:assert/strict");
test("Source fixtures require distinct participants, season and unique ID", async () => {
  const { fixture } = await import("../../scripts/hockey-catalog.mjs");
  const game = {
    id: 101,
    date: "2026-12-31",
    league: { id: 7, season: 2026 },
    teams: { home: { id: 1 }, away: { id: 2 } },
    status: { short: "FT" },
  };
  const seen = new Set(),
    ids = new Set([1, 2]);
  assert(!fixture(game, 8, ids, seen));
  assert(!fixture(game, 7, new Set([1]), seen));
  assert(!fixture({ ...game, teams: { home: { id: 1 }, away: { id: 1 } } }, 7, ids, seen));
  assert(!fixture({ ...game, league: { id: 7, season: 2025 } }, 7, ids, seen));
  assert.equal(fixture(game, 7, ids, seen).home, 1);
  assert(!fixture(game, 7, ids, seen));
});
test("Ambiguous clubs remain unassigned unless individually reviewed", async () => {
  const { reconcile } = await import("../../scripts/hockey-catalog.mjs");
  const teams = [
      { id: 5, name: "Andes" },
      { id: 6, name: "Andés" },
    ],
    clubs = [{ name: "Andes", players: 5 }];
  assert.equal(reconcile(clubs, teams)[0].sourceId, null);
  assert.deepEqual(reconcile(clubs, teams, { Andes: 6 })[0], { ...clubs[0], sourceId: 6 });
  assert.throws(() => reconcile([...clubs, ...clubs], teams, { Andes: 6 }));
});
