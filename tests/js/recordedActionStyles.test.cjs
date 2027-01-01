const { test } = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
const { createLeague, defaultConfig } = require(root + "create.mts");
const { setupFor } = require(root + "lines.mts");
const { blank, fileGame } = require(root + "records.mts");
const { checkLeague } = require(root + "storage.mts");
const { recordedActionStyles: read, playerPlayStyle } = require(root + "playerPlayStyle.mts");
const { engineFor } = require("../../src/renderer/sim/engine/registry.mts");

function fixture() {
  const l = createLeague({
    ...defaultConfig(),
    seed: 2823,
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    injuries: false,
  });
  return l;
}

function withPeers() {
  const l = fixture();
  const [target, ...wings] = Object.values(l.players).filter(
    (p) => p.position === "LW" && p.status === "club" && p.clubId !== l.user,
  );
  const [defender, ...defense] = Object.values(l.players).filter(
    (p) => p.position === "LD" && p.status === "club" && p.clubId !== l.user,
  );
  const line = (p, actions) => ({
    ...blank(l.season, false, p.clubId),
    gp: 20,
    toi: 18000,
    ...actions,
  });
  for (const p of wings.slice(0, 8))
    l.stats[p.id] = line(p, { hits: 13, blocks: 8, takeaways: 10 });
  for (const p of defense.slice(0, 8))
    l.stats[p.id] = line(p, { hits: 10, blocks: 25, takeaways: 16 });
  for (const p of [target, defender])
    l.stats[p.id] = line(p, { hits: 30, blocks: 23, takeaways: 6 });
  return { l, target, defender, wings };
}

test("equal totals support different position-relative mixes without private grade or personality reads", () => {
  const { l, target, defender } = withPeers();
  const expected = read(l, target.id);
  assert.deepEqual(expected, {
    season: l.season,
    position: "Wing",
    games: 20,
    hits: { count: 30, per60: 6, peers: 8, tendency: "More recorded hits", confidence: "Moderate" },
    blocks: {
      count: 23,
      per60: 4.6,
      peers: 8,
      tendency: "More recorded blocks",
      confidence: "Moderate",
    },
    takeaways: null,
  });
  assert.equal(read(l, defender.id).blocks.tendency, null);
  assert.equal(read(l, defender.id).hits.tendency, "More recorded hits");
  for (const field of ["ratings", "potential", "abilities", "personality", "contract"])
    Object.defineProperty(target, field, {
      get() {
        throw new Error("Read private " + field);
      },
    });
  l.user = target.clubId;
  Object.defineProperty(l, "scouting", {
    get() {
      throw new Error("Read unverified scouting");
    },
  });
  assert.deepEqual(read(l, target.id), expected);
});

test("missing or sparse individual metrics and missing peer measures stay unknown", () => {
  const { l, target, wings } = withPeers();
  const row = l.stats[target.id];
  assert.equal(read(l, target.id).takeaways, null);
  row.blocks = NaN;
  assert.equal(read(l, target.id).blocks, null);
  for (const peer of wings.slice(0, 3)) l.stats[peer.id].hits = 0;
  assert.equal(read(l, target.id), null);
  for (const peer of wings.slice(0, 3)) l.stats[peer.id].hits = 10;
  for (const changes of [{ gp: 7 }, { toi: 7100 }, { playoffs: true }, { season: l.season - 1 }]) {
    l.stats[target.id] = { ...row, ...changes };
    assert.equal(read(l, target.id), null);
  }
  l.stats[target.id] = row;
  const saved = checkLeague(
    JSON.parse(
      JSON.stringify(l, (key, value) =>
        key === "blocks" && !Number.isFinite(value) ? undefined : value,
      ),
    ),
  );
  assert.deepEqual(read(saved, target.id), read(l, target.id));
  saved.season++;
  assert.equal(read(saved, target.id), null);
});

test("0.35 records actor attribution for hits, takeaways and shot blocks through the game filing path", async () => {
  const l = fixture();
  const engine = engineFor({ id: "blue-line-live", version: "0.35.0" });
  assert.ok(engine);
  const seen = { hits: 0, takeaways: 0, blocks: 0 };
  for (const game of l.schedule.slice(0, 4)) {
    const setup = setupFor(l, game);
    const result = await engine.result(setup);
    const counts = new Map();
    for (const event of result.events) {
      const action =
        event.type === "hit"
          ? "hits"
          : event.type === "takeaway"
            ? "takeaways"
            : event.type === "shot" && event.outcome === "blocked"
              ? "blocks"
              : null;
      if (!action) continue;
      const actor = action === "blocks" ? event.other : event.player;
      assert.ok(actor, action + " should name the acting skater");
      const key = actor + ":" + action;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      seen[action]++;
    }
    const prior = structuredClone(l.stats);
    fileGame(l, game, result, () => game.date, setup);
    for (const [id, stats] of Object.entries(result.final.players)) {
      if (!stats.toi) continue;
      for (const action of Object.keys(seen)) {
        const n = counts.get(id + ":" + action) ?? 0;
        assert.equal(stats[action], n);
        assert.equal(l.stats[id][action] - (prior[id]?.[action] ?? 0), n);
      }
      assert.equal(read(l, id), null, "too early to describe this player's style");
      assert.equal(playerPlayStyle(l, id)?.observed ?? null, null);
    }
  }
  assert.ok(Object.values(seen).every((count) => count > 0));
});
