const test = require("node:test");
const assert = require("node:assert/strict");
const bracket = require("../fixtures/shortBracket.cjs");

const isMvp = (a) => a.name === "Playoff MVP";

test("#201 playoff MVP ranks points, goals and stable IDs regardless of save order", async () => {
  const { x, l } = await bracket();
  const club = Object.values(l.players).filter((p) => p.clubId === l.user);
  const [a, b, c, d, idle] = club
    .filter((p) => p.position !== "G")
    .map((p) => p.id)
    .sort();
  const goalie = club.find((p) => p.position === "G").id;
  const other = Object.values(l.players).find((p) => p.clubId && p.clubId !== l.user).id;
  const rows = [
    [a, { gp: 3, g: 1, a: 4 }],
    [c, { gp: 3, g: 2, a: 3 }],
    [b, { gp: 3, g: 2, a: 3 }],
    [d, { gp: 3, g: 0, a: 6 }],
    [idle, { gp: 0, g: 0, a: 0 }],
    [goalie, { gp: 3, g: 0, a: 7 }],
    [other, { gp: 3, g: 8, a: 0 }],
  ];
  const race = () => x.awardRaces(l, l.user).find(isMvp).list;
  for (const order of [rows, [...rows].reverse()]) {
    l.playoffStats = Object.fromEntries(order);
    assert.deepEqual(
      race().map((r) => r.playerId),
      [d, b, c, a],
    );
    assert.equal(x.awardsNow(l).find(isMvp), undefined);
    delete l.playoffStats[d];
    assert.equal(x.awardsNow(l, l.user).find(isMvp).playerId, b);
    assert.equal(race()[0].score, 5);
  }
  l.playoffStats = Object.fromEntries(rows.slice(4));
  assert.equal(x.awardsNow(l, l.user).find(isMvp), undefined);
});

test("#201 loading an older playoff award never reranks the saved winner", async () => {
  const { x, l } = await bracket();
  const { checkLeague } = await import("../../src/renderer/sim/franchise/storage.mts");
  let end = l;
  for (let day = 0; day < 24 && end.phase === "Playoffs"; day++)
    end = (await x.advance(end, x.quickEngine, "day")).league;
  const h = end.history[0];
  const award = h.awards.find(isMvp);
  const [first, second] = x.awardRaces(end, h.champion).find(isMvp).list;
  const line = end.playoffStats[first.playerId];
  Object.assign(end.playoffStats[second.playerId], { g: line.g, a: line.a });
  const tied = x.awardRaces(end, h.champion).find(isMvp).list;
  award.playerId = tied[1].playerId;
  award.name2 = "playoff points for the champions";
  const opened = checkLeague(JSON.parse(JSON.stringify(end)));
  assert.deepEqual(opened.history[0].awards.find(isMvp), award);
  assert.notEqual(x.awardsNow(opened, h.champion).find(isMvp).playerId, award.playerId);
});
