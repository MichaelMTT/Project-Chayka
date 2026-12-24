const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../../src/renderer/models/frontOffice.mts");

let next = 1;
const player = (team, overall, extra = {}) => {
  const { file, bio, ...rest } = extra, id = next++;
  return {
    offset: id * 964, playerId: id, name: "Player " + id, team, owner: team, position: "C", salary: 2e6, term: 2, statusCode: 0, injury: null,
    bio: { overall, birth: "1999-01-01", potential: "Top 6 F", ...bio },
    file: { abilities: [], clauses: [0, 0], clauseTeams: [0, 0], extension: null, extensionClauses: [], ask: null, talksLeft: 3, morale: null, ...file },
    ...rest,
  };
};
const league = (players = [], extra = {}) => {
  const goalies = [1, 2].flatMap((t) => [80, 78].map((o) => player(t, o, { position: "G" })));
  const record = (team, wins, losses) => ({ team, wins, losses, otl: 0, points: wins * 2 });
  return {
    teams: { 1: "Ottawa Senators", 2: "Anaheim Ducks" }, players: [...players, ...goalies],
    office: { picks: [], block: [], lines: [], ...extra.office },
    overview: { year: 2026, simulationDate: "2026-10-22", cap: 104e6, capEnabled: true, minimum: 850000,
      season: { records: extra.records ?? [record(1, 5, 5), record(2, 5, 5)], openingTeams: [], games: [] } },
  };
};
const side = (club, players = [], picks = []) => ({ club, players, picks });

test("value rises with rating and falls with age", async () => {
  const { playerValue } = await load(), d = league();
  const value = (o, bio) => playerValue(player(1, o, { bio }), d);
  assert.ok(value(92) > value(88) && value(88) > value(82));
  assert.ok(value(86, { birth: "1988-01-01" }) < value(86));
  assert.equal(playerValue(player(1, null), d), null);
});

test("a club accepts fair value, wants more when close and declines a poor offer", async () => {
  const { judge } = await load();
  const star = player(2, 88), equal = player(1, 88), near = player(1, 87), poor = player(1, 78);
  const d = league([star, equal, near, poor]);
  assert.equal(judge(d, side(1, [equal]), side(2, [star])).outcome, "accept");
  assert.notEqual(judge(d, side(1, [near]), side(2, [star])).outcome, "accept");
  assert.equal(judge(d, side(1, [poor]), side(2, [star])).outcome, "decline");
  assert.equal(judge(d, side(1, [equal]), side(2)).outcome, "decline");
});

test("no-movement clauses stop a trade unless the player would rather leave", async () => {
  const { judge } = await load();
  const held = player(1, 88, { file: { clauses: [4] } }), unhappy = player(1, 88, { file: { clauses: [4], morale: { overall: 30 } } }), back = player(2, 86);
  const d = league([held, unhappy, back]);
  assert.equal(judge(d, side(1, [held]), side(2, [back])).outcome, "decline");
  assert.equal(judge(d, side(1, [unhappy]), side(2, [back])).outcome, "accept");
});

test("the other club refuses a deal that breaks its cap or leaves one goalie", async () => {
  const { judge } = await load();
  const costly = player(1, 90, { salary: 12e6 }), back = player(2, 84, { salary: 1e6 }), pile = player(2, 80, { salary: 95e6 });
  const d = league([costly, back, pile]);
  assert.equal(judge(d, side(1, [costly]), side(2, [back])).outcome, "decline");
  const plain = league([player(1, 90)]);
  const goalie = plain.players.find((p) => p.team === 2);
  assert.equal(judge(plain, side(1, [plain.players[0]]), side(2, [goalie])).outcome, "decline");
});

test("a sweetener settles the deal it is added to", async () => {
  const { judge, sweetener } = await load();
  const target = player(2, 88), offer = player(1, 87), extra = player(1, 81);
  const d = league([target, offer, extra]);
  const added = sweetener(d, side(1, [offer]), side(2, [target]));
  assert.ok(added);
  assert.equal(judge(d, side(1, [offer, ...added.players], added.picks), side(2, [target])).outcome, "accept");
});

test("extension replies follow the asking price", async () => {
  const { answer, canExtend, requiredSalary } = await load();
  const p = player(1, 85, { term: 1, file: { ask: { salary: 6e6, term: 4 }, morale: { overall: 60 } } }), d = league([p]);
  const none = [0, 0, 0, 0], reply = (salary, clauses = none) => answer(p, d, { salary, term: 4, clauses }).outcome;
  assert.equal(reply(6e6), "accept");
  assert.equal(reply(3e6), "insulted");
  assert.ok(requiredSalary(p, d, { term: 4, clauses: [4, 4, 4, 4] }) < requiredSalary(p, d, { term: 4, clauses: none }));
  assert.equal(requiredSalary(p, d, { term: 4, clauses: none }) % 5000, 0);
  assert.equal(canExtend(p), true);
  assert.equal(canExtend(player(1, 85, { term: 2 })), false);
  assert.equal(canExtend(player(1, 85, { term: 1, file: { extension: { salary: 1, term: 1 } } })), false);
});

test("abilities without a recorded effect say so", async () => {
  const { describeAbility, tiers } = await import("../../src/renderer/models/abilities.mts");
  assert.deepEqual(tiers, ["None", "Specialist", "All-Star", "Elite"]);
  assert.notDeepEqual(describeAbility(0, 1), describeAbility(0, 3));
  // Every ability the editor offers has effects. The three the game marks unused do not.
  for (let id = 0; id <= 30; id++) {
    const unused = [10, 14, 20].includes(id);
    for (const tier of [1, 2, 3]) assert.equal(describeAbility(id, tier) === null, unused, `ability ${id}`);
  }
});
