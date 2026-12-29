const test = require("node:test");
const assert = require("node:assert/strict");
const bracket = require("../fixtures/shortBracket.cjs");
test("#176 both sides of each clincher, Record result and calendar", async () => {
  const { x, l } = await bracket();
  let before = l;
  const seen = new Set();
  for (let i = 0; i < 24 && before.phase === "Playoffs"; i++) {
    const after = (await x.advance(before, x.quickEngine, "day")).league;
    for (const g of before.schedule.filter((g) => g.date === before.date && !g.result)) {
      const s = after.series.find((s) => s.id === g.series);
      if (!s.winner) continue;
      for (const user of s.clubs) {
        const start = { ...before, user };
        const setup = x.setupFor(start, g);
        const watched = x.recordWatched(start, g.id, await x.quickEngine.result(setup), setup);
        for (const end of [watched, { ...after, user }]) {
          const r = x.newSeriesOutcome(start, end);
          const won = user === s.winner;
          const title =
            s.round === 1
              ? won
                ? "Advanced"
                : "Eliminated"
              : won
                ? "Champions"
                : "Lost the final";
          assert.equal(r.title, title);
          assert.equal(r.game.id, g.id);
          assert.equal(
            r.opponent,
            s.clubs.find((c) => c !== user),
          );
          assert.equal(r.tally[won ? 0 : 1], 2);
          assert.equal(r.pending, won && s === after.series[0]);
          assert.deepEqual(x.seriesOutcome(JSON.parse(JSON.stringify(end))), r);
          assert.equal(x.newSeriesOutcome(end, end), undefined);
          assert.ok(x.recapOf(start, end).games.some((game) => game.id === g.id));
          seen.add(title);
        }
      }
    }
    before = after;
  }
  assert.equal(seen.size, 4);
  const start = { ...l, user: before.series[0].winner };
  const week = (await x.advance(start, x.quickEngine, "week")).league;
  assert.equal(x.newSeriesOutcome(start, week).next, before.series[1].winner);
  assert.equal(x.newSeriesOutcome(week, structuredClone(week)), undefined);
  assert.equal(x.seriesOutcome({ ...before, user: "spectator" }), undefined);
});
