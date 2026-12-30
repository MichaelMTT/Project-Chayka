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

test("#156 pending waiver blocks a move and split salary stays with the player across both jobs", async () => {
  const { l, x, a, b, summer } = await fixture();
  const p = x.roster(l, a).find((t) => t.position !== "G" && !t.injury);
  p.contract = { entry: false, salary: 975000, minorSalary: 175000, years: 4 };
  p.firstDeal = { age: 22, season: l.season - 5 };
  const reload = (league) => x.checkLeague(JSON.parse(JSON.stringify(league)));
  const invited = x.issueInvitation(l);
  const id = invited.employment.offer.id;
  const wire = reload(x.sendDown(invited, p.id));
  assert.ok(x.onWaivers(wire, wire.players[p.id]));
  assert.equal(x.payroll(wire, a).used, x.payroll(invited, a).used);
  const before = JSON.stringify(wire);
  assert.throws(() => x.acceptInvitation(wire, id), /Resolve/);
  assert.equal(JSON.stringify(wire), before);
  const next = reload(x.acceptInvitation(invited, id));
  assert.equal(next.user, b);
  summer(next, a);
  const again = x.issueInvitation(next);
  const back = reload(x.acceptInvitation(again, again.employment.offer.id));
  assert.equal(back.user, a);
  for (const league of [next, back]) {
    const contract = league.players[p.id].contract;
    assert.equal(contract.salary, 975000);
    assert.equal(contract.minorSalary, 175000);
    assert.equal(contract.oneWay, undefined);
    assert.equal(league.assistant.off, true);
  }
});

test("#157 the original club keeps its game record through a return appointment", async () => {
  const { l, x, a, b, summer } = await fixture();
  const { beforeRecords, recordBook } =
    await import("../../src/renderer/sim/franchise/recordBook.mts");
  const p = x.roster(l, a).find((player) => player.position !== "G");
  const game = { id: "before-move", date: l.date, home: a, away: b };
  const line = {
    ...(await import("../../src/renderer/sim/engine/contract.mts")).emptyStats(),
    g: 3,
    toi: 980,
  };
  const report = { score: [3, 0], final: { players: { [p.id]: line } } };
  const file = beforeRecords(l, game, report);
  game.result = { score: report.score };
  const { blank } = await import("../../src/renderer/sim/franchise/records.mts");
  l.stats[p.id] = { ...blank(l.season, false, a), ...line, gp: 1 };
  file();
  const marks = (league, club) =>
    recordBook(league, club, "game", false).rows.find((r) => r.key === "g").marks;
  const original = structuredClone(marks(l, a));
  assert.equal(original[0].id, p.id);
  assert.equal(original[0].value, 3);
  let current = l;
  for (const to of [b, a]) {
    const invited = x.issueInvitation(current);
    const next = x.acceptInvitation(invited, invited.employment.offer.id);
    const saved = x.checkLeague(JSON.parse(JSON.stringify(next)));
    assert.equal(saved.user, to);
    assert.deepEqual(marks(saved, a), original);
    assert.deepEqual(marks(saved, b), []);
    if (to === b) {
      current = saved;
      summer(current, a);
    }
  }
});
