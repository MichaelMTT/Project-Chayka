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
  other.name = p.name = "Alex Namesake";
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
  const { socialMentions } = await import(f + "socialMentions.mts");
  assert.deepEqual(
    socialMentions(l)(post.text, post.clubs, post.mentions)
      .filter((part) => part.target?.kind === "player")
      .map((part) => part.target.id),
    [other.id, p.id, p.id],
  );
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

test("combines a dated NHL season first into the official record post and leaves other season firsts alone", async () => {
  const x = await load();
  const { l, p, rival, game, event } = fixture(x);
  const prospect = x.roster(l, l.user)[1];
  prospect.birth = String(l.season - 20) + "-04-02";
  prospect.drafted = null;
  const goal = { player: prospect.id, clubId: l.user, period: 1, clock: 30, assists: [] };
  const g = game("season-first", x.addDays(l.date, -1));
  const later = game("later-nhl-goal");
  const ahl = game("f-season-first", g.date);
  for (const match of [g, later]) match.result.goals = [goal];
  const affiliateProspect = x.roster(l, l.user, "minors")[0];
  affiliateProspect.birth = prospect.birth;
  affiliateProspect.drafted = null;
  ahl.result.goals = [{ ...goal, player: affiliateProspect.id }];
  l.schedule = [g, later];
  l.affiliate.schedule = [ahl];

  // The season first belongs to the dated scoring club, even when the player moves later.
  prospect.clubId = rival;
  const before = x.feed(l);
  const seasonFirst = before.find((p) => p.id.startsWith("firstLeague-"));
  const ahlFirst = before.find((p) => p.id.startsWith("firstAHL-"));
  assert.ok(seasonFirst && ahlFirst);
  assert.deepEqual(x.feed({ ...l, recordBook: { events: [] } }), before);

  const record = event(g, "career-threshold", {
    playerId: p.id,
    text: p.name + " reached 100 wins.",
  });
  const misplaced = { ...record, playoffs: true };
  assert.deepEqual(x.feed({ ...l, recordBook: { events: [misplaced] } }), before);

  l.recordBook = { events: [record] };
  const posts = x.feed(l);
  const [combined] = recordsIn(x, l);
  assert.equal(combined.text, record.text + " " + seasonFirst.text);
  assert.equal(combined.playerId, p.id);
  assert.equal(combined.who.kind, "League");
  assert.deepEqual(combined.clubs, [l.user]);
  assert.deepEqual(combined.replies[1], seasonFirst.replies[0]);
  assert.ok(!posts.some((p) => p.id.startsWith("firstLeague-")));
  assert.ok(posts.some((p) => p.id === ahlFirst.id && p.text === ahlFirst.text));
  assert.ok(posts.filter((p) => p.gameId === g.id).length <= 2);
  assert.deepEqual(x.feed(JSON.parse(JSON.stringify(l))), posts);
});
