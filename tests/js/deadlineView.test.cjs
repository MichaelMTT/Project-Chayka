const { test } = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/franchise/";
const { createLeague, defaultConfig, seasonDates } = require(root + "create.mts");
const { addDays, logMove, roster } = require(root + "core.mts");
const { deadlineView } = require(root + "deadlineView.mts");
const { checkLeague } = require(root + "storage.mts");

test("deadline shows competing live bids and dated completed trades without reading private ratings", () => {
  const l = createLeague({ ...defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed: 275 });
  const [a, b, c] = l.clubs.filter(({ id }) => id !== l.user).map(({ id }) => id);
  const [target, listed] = roster(l, l.user).filter((p) => p.position !== "G");
  const pick = l.picks.find((p) => p.owner === l.user);
  const cutoff = seasonDates(l.season).deadline;
  l.date = addDays(cutoff, -2);
  l.block = [listed.id];
  const offer = (id, from, to, date, players, picks = []) => ({
    id,
    date,
    clubs: [from, to],
    players: [[], players],
    picks: [[], picks],
  });
  l.offers = [
    offer("one", a, l.user, l.date, [target.id], [pick.id]),
    offer("repeat", a, l.user, l.date, [target.id, listed.id], [pick.id]),
    offer("rival", b, l.user, l.date, [target.id], [pick.id]),
    offer("expired", c, l.user, addDays(l.date, -7), [target.id]),
    offer("future", c, l.user, addDays(l.date, 1), [target.id]),
    offer("private", c, a, l.date, []),
  ];
  logMove(l, "Trade", "Recorded swap", b, c);
  logMove(l, "Offer", "Not a completed trade", a, c);
  l.earlierMoves = [
    { kind: "Trade", date: addDays(l.date, -7), text: "Old swap", clubs: [a, c] },
    { kind: "Trade", date: addDays(l.date, -6), text: "Rolling window trade", clubs: [a, b] },
    { kind: "Trade", date: addDays(l.date, 1), text: "Future record", clubs: [a, c] },
  ];
  const before = JSON.stringify(l);
  const view = deadlineView(l);
  assert.deepEqual(
    view.offers.map(({ id, until }) => [id, until]),
    [
      ["one", cutoff],
      ["repeat", cutoff],
      ["rival", cutoff],
    ],
  );
  assert.deepEqual(
    view.competition.map(({ key, count }) => [key, count]),
    [
      ["player/" + target.id, 2],
      ["pick/" + pick.id, 2],
    ],
  );
  assert.deepEqual(
    view.listed.map(({ name }) => name),
    [listed.name],
  );
  assert.deepEqual(
    view.completed.map(({ text }) => text),
    ["Recorded swap", "Rolling window trade"],
  );
  assert.equal(JSON.stringify(l), before);
  assert.deepEqual(deadlineView(checkLeague(JSON.parse(before))), view);
  for (const p of Object.values(l.players)) {
    for (const field of ["ratings", "potential"]) {
      Object.defineProperty(p, field, {
        get() {
          throw Error("Read private " + field);
        },
      });
    }
  }
  assert.deepEqual(deadlineView(l), view);
});
