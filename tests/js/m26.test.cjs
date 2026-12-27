const test = require("node:test");
const assert = require("node:assert/strict");

test("M26: new leagues default to 42 home and 42 road games and respect custom lengths", async () => {
  const { createLeague, defaultConfig } = await import("../../src/renderer/sim/franchise/create.mts");
  const config = { ...defaultConfig(), seed: 26 };
  for (const [settings, games] of [[config, 84], [{ ...config, games: 82 }, 82]]) {
    const league = createLeague(settings);
    assert.equal(league.schedule.length, 32 * games / 2);
    for (const club of league.clubs) {
      const dates = league.schedule.filter(g => g.home === club.id || g.away === club.id);
      assert.equal(dates.length, games);
      assert.equal(new Set(dates.map(g => g.date)).size, games);
      assert.equal(dates.filter(g => g.home === club.id).length, games / 2);
    }
  }
});
