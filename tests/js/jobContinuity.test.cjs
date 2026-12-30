const test = require("node:test");
const assert = require("node:assert/strict");
const fixture = require("./jobFixture.cjs");

test("#157 former players, rivals and trade reports survive two accepted jobs and reloads", async () => {
  const { l, x, a, b, c, summer } = await fixture();
  const { rivalOf, tradesWith } = await import("../../src/renderer/sim/franchise/rivals.mts");
  const rival = rivalOf(l, c).name;
  const destination = rivalOf(l, b).name;
  const move = (league) => {
    const invited = x.issueInvitation(league);
    const next = x.acceptInvitation(invited, invited.employment.offer.id);
    return x.checkLeague(JSON.parse(JSON.stringify(next)));
  };
  function exchange(league, other, id, note) {
    const clubs = [league.user, other];
    const players = clubs.map((club) => [
      x.roster(league, club).find((p) => p.position !== "G").id,
    ]);
    x.swap(league, { id, date: league.date, clubs, players, picks: [[], []] });
    tradesWith(league, other).at(-1).note = note;
    return players[0][0];
  }
  const former = exchange(l, c, "first", "Private to A");
  const name = l.players[former].name;
  const oldHistory = structuredClone(l.history);
  const next = move(l);
  assert.equal(next.user, b);
  assert.deepEqual(next.history, oldHistory);
  assert.equal(next.players[former].clubId, c);
  assert.equal(next.players[former].name, name);
  assert.equal(rivalOf(next, b), null);
  assert.ok(rivalOf(next, a).name);
  assert.equal(rivalOf(next, c).name, rival);
  assert.deepEqual(tradesWith(next, c), []);
  const second = exchange(next, c, "second", "Private to B");
  assert.deepEqual(
    tradesWith(next, c).map((t) => t.note),
    ["Private to B"],
  );
  const publicHistory = x.careerTradeHistory(next);
  assert.deepEqual(
    publicHistory.map((t) => [t.managedClubId, t.partnerId, ...t.sentPlayers]),
    [
      [a, c, former],
      [b, c, second],
    ],
  );
  assert.doesNotMatch(JSON.stringify(publicHistory), /Private to/);
  summer(next, a);
  const back = move(next);
  assert.equal(back.user, a);
  assert.equal(rivalOf(back, a), null);
  assert.equal(rivalOf(back, b).name, destination);
  assert.equal(rivalOf(back, c).name, rival);
  assert.deepEqual(
    tradesWith(back, c).map((t) => t.note),
    ["Private to A"],
  );
  assert.deepEqual(x.careerTradeHistory(back), publicHistory);
  assert.deepEqual(back.history, next.history);
  assert.equal(back.players[former].name, name);
  assert.equal(back.players[former].clubId, next.players[former].clubId);
});
