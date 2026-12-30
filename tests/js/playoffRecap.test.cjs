const test = require("node:test");
const assert = require("node:assert/strict");
const bracket = require("../fixtures/shortBracket.cjs");

async function finished() {
  const { x, l } = await bracket();
  const recap = await import("../../src/renderer/sim/franchise/playoffRecap.mts");
  const { checkLeague } = await import("../../src/renderer/sim/franchise/storage.mts");
  let end = l;
  for (let i = 0; i < 24 && end.phase === "Playoffs"; i++)
    end = (await x.advance(end, x.quickEngine, "day")).league;
  const league = checkLeague(JSON.parse(JSON.stringify(end)));
  return { ...recap, l: league, h: league.history[0] };
}

test("#201 missing brackets differ from a recorded missed postseason", async () => {
  const { clubSeries, l, h } = await finished();
  for (const club of l.clubs) {
    l.user = club.id;
    const rows = h.series.filter((s) => s.clubs.includes(l.user));
    assert.deepEqual(clubSeries(l, h), rows);
    for (const series of [
      undefined,
      [],
      h.series.slice(-1).filter((s) => !s.clubs.includes(l.user)),
    ])
      assert.equal(clubSeries(l, { ...h, series }), undefined);
  }
});

test("#201 every clincher needs the corresponding final game in this season", async () => {
  const { clincher, l, h } = await finished();
  for (const s of h.series) {
    const games = l.schedule.filter(
      (g) => g.series && s.clubs.includes(g.home) && s.clubs.includes(g.away),
    );
    const last = games.at(-1);
    const result = last.result;
    const [home, away] = result.score;
    assert.deepEqual(clincher(l, h, s), {
      n: games.length,
      winner: home > away ? last.home : last.away,
      goals: Math.max(home, away),
      against: Math.min(home, away),
      finish: result.finish,
    });
    assert.equal(clincher(l, { ...h, year: h.year - 1 }, s), undefined);
    assert.equal(clincher({ ...l, date: "1900-01-01" }, h, s), undefined);
    delete last.result;
    assert.equal(clincher(l, h, s), undefined);
    last.result = { ...result, score: [away, home] };
    assert.equal(clincher(l, h, s), undefined);
    last.result = result;
  }
});

test("#201 a roster move cannot transfer points or change the scorer's playoff crest", async () => {
  const { playoffScorers, l, h } = await finished();
  const winner = h.awards.find((a) => a.name === "Playoff MVP").playerId;
  l.players[winner].clubId = h.runnerUp;
  const best = playoffScorers(l, h, h.champion)[0];
  assert.equal(best.id, winner);
  assert.equal(best.clubId, h.champion);
  assert.ok(!playoffScorers(l, h, h.runnerUp).some((p) => p.id === winner));
  assert.equal(l.players[winner].clubId, h.runnerUp);
  assert.deepEqual(playoffScorers(l, { ...h, year: h.year - 1 }), []);
});

test("#201 saved MVP criteria preserve legacy rules and acknowledge missing data", async () => {
  const { playoffMvpRule } = await import("../../src/renderer/sim/franchise/playoffRecap.mts");
  assert.equal(
    playoffMvpRule("playoff points for the champions, then goals, then player ID"),
    "Most playoff points by a skater on the winning team, then goals, then player ID.",
  );
  assert.equal(
    playoffMvpRule("playoff points for the champions"),
    "Playoff points among players on the winning team.",
  );
  assert.equal(playoffMvpRule("  Saved historical rule.  "), "Saved historical rule.");
  assert.equal(playoffMvpRule("   "), "Selection criteria unavailable");
  assert.equal(playoffMvpRule(), "Selection criteria unavailable");
});
