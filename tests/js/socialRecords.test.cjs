const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(["core", "create", "social"].map((name) => import(f + name + ".mts")))),
  );

function fixture(x) {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
  const [rival, unrelated] = l.clubs.filter((c) => c.id !== l.user).map((c) => c.id);
  const p = x.roster(l, l.user)[0],
    other = x.roster(l, rival)[0];
  l.schedule = [];
  const game = (id, date = l.date, result = true, series) => ({
    id,
    date,
    home: l.user,
    away: rival,
    ...(series && { series }),
    ...(result && {
      result: { score: [1, 0], finish: "REG", shots: [25, 22], goals: [], stars: [] },
    }),
  });
  const event = (g, id, extra) => ({
    id,
    gameId: g.id,
    date: g.date,
    clubId: l.user,
    playerId: p.id,
    playoffs: !!g.series,
    kind: "milestone",
    scope: "league",
    text: p.name + " reached 100 regular-season league goals.",
    ...extra,
  });
  return { l, rival, unrelated, p, other, game, event };
}

const recordsIn = (x, l) => x.feed(l).filter((p) => p.id.startsWith("records-"));

test("one confirmed Social post preserves distinct records and the career threshold from the same final", async () => {
  const x = await load();
  const { l, p, rival, other, game, event } = fixture(x);
  const g = game("source-game");
  l.schedule = [g];
  const text = other.name + " set a regular-season league record with 45 saves.";
  const clubText = p.name + " set a club record with 5 points in a game.";
  l.recordBook = {
    events: [
      event(g, "milestone"),
      event(g, "club-record", { scope: "club", kind: "broken", text: clubText }),
      event(g, "league-record", { clubId: rival, playerId: other.id, kind: "broken", text }),
      event(g, "same-copy-of-record", { clubId: rival, playerId: other.id, kind: "broken", text }),
    ],
  };
  // The award is attributed to the player’s club on the game sheet, even following a trade.
  other.clubId = l.user;
  const before = JSON.stringify(l);
  const [post, extra] = recordsIn(x, l);
  assert.equal(extra, undefined);
  assert.equal(post.id, "records-source-game");
  assert.equal(post.gameId, g.id);
  assert.equal(post.date, g.date);
  assert.equal(post.playerId, other.id);
  assert.equal(post.who.kind, "League");
  assert.deepEqual(post.clubs, [rival, l.user]);
  assert.equal(post.text, text + " " + l.recordBook.events[0].text + " " + clubText);
  assert.equal(post.replies[0].who.handle, "@TicketDrawer");
  assert.equal(post.rumour, undefined);
  assert.deepEqual(recordsIn(x, JSON.parse(before)), [post]);
  assert.deepEqual(
    recordsIn(x, { ...l, recordBook: { events: [...l.recordBook.events].reverse() } }),
    [post],
  );
  assert.equal(
    JSON.stringify(l),
    before,
    "rendering does not change the record book or random stream",
  );
  assert.ok(x.feed(l).filter((p) => p.gameId === g.id).length <= 2);
});

test("record replies cannot surface an unfinished, invalid, future or out-of-window game", async () => {
  const x = await load();
  const { l, unrelated, game, event } = fixture(x);
  const final = game("final-result", l.date, true, "series-one");
  const past = game("too-early", x.addDays(l.date, -46));
  const future = game("later", x.addDays(l.date, 1));
  const pending = game("pending", l.date, false);
  const never = game("missing");
  l.schedule = [final, past, future, pending];
  const misdated = event(final, "misdated", { date: x.addDays(l.date, -1), text: "Wrong date." });
  const wrongStage = event(final, "wrong-stage", { playoffs: false, text: "Wrong phase." });
  const wrongClub = event(final, "wrong-club", { clubId: unrelated, text: "Wrong club." });
  const valid = event(final, "club-tie", {
    scope: "club",
    kind: "tied",
    text: "Tied the club playoff record.",
  });
  l.recordBook = {
    events: [
      valid,
      valid,
      misdated,
      wrongStage,
      wrongClub,
      ...[past, future, pending, never].map((g) => event(g, g.id)),
    ],
  };
  const posts = recordsIn(x, l);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].text, valid.text);
  assert.equal(posts[0].gameId, final.id);
  assert.equal(posts[0].who.kind, "Club");
  assert.equal(posts[0].who.clubId, l.user);
  assert.deepEqual(recordsIn(x, { ...l, level: "AHL" }), []);
});

test("legacy feeds and ordinary season firsts still work beside a distinct career milestone", async () => {
  const x = await load();
  const { l, p, other, game, event } = fixture(x);
  const prospect = x.roster(l, l.user)[1];
  prospect.birth = String(l.season - 20) + "-04-02";
  prospect.drafted = null;
  const g = game("season-first");
  g.result.goals = [{ player: prospect.id, clubId: l.user, period: 1, clock: 30, assists: [] }];
  l.schedule = [g];
  const before = x.feed(l);
  const seasonFirst = before.find((p) => p.id.startsWith("firstLeague-"));
  assert.ok(seasonFirst, "the already supported season first has a post");
  assert.deepEqual(x.feed({ ...l, recordBook: { events: [] } }), before);

  l.recordBook = {
    events: [event(g, "career-threshold", { playerId: p.id, text: p.name + " reached 100 wins." })],
  };
  const posts = x.feed(l);
  assert.ok(posts.some((p) => p.id === seasonFirst.id && p.text === seasonFirst.text));
  assert.equal(recordsIn(x, l).length, 1);
  assert.equal(recordsIn(x, l)[0].playerId, p.id);
  assert.notEqual(recordsIn(x, l)[0].playerId, other.id);
});
