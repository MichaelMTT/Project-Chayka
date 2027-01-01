// Posts and the ticker repeat what happened in the career, change nothing and stay the same.
const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "season", "social", "ticker"].map(
        (n) => import(`${sim}franchise/${n}.mts`),
      ),
    )),
    await import(`${sim}ui/pages.mts`),
  );
const small = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const linked = (x, s) => {
  if (!s || s.kind === "player") return true;
  const [tab, inner] = (s.tab ?? "").split("/");
  return x.pages.includes(s.page) && (!tab || x.tabsOf[s.page].includes(tab)) && !inner;
};

test("through a season the posts stay true, repeatable and free of side effects", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x),
    seen = 0;
  const memes = new Set(),
    said = new Map();
  for (let i = 0; i < 60 && l.season === small(x).season; i++) {
    const before = JSON.stringify(l),
      posts = x.feed(l),
      line = x.ticker(l);
    assert.equal(JSON.stringify(l), before);
    assert.deepEqual(x.feed(JSON.parse(before)), posts);
    assert.equal(new Set(posts.map((p) => p.id)).size, posts.length, "every post has its own id");
    assert.ok(posts.length <= 70);
    const replies = posts.flatMap((p) => p.replies.map((r) => r.text));
    assert.equal(new Set(replies).size, replies.length);
    for (const date of new Set(posts.map((p) => p.date)))
      assert.ok(posts.filter((p) => p.date === date).length <= 7);
    for (const p of posts) {
      seen++;
      assert.ok(p.date <= l.date, "nobody posts from the future");
      assert.ok(!/undefined|NaN|null/.test(JSON.stringify(p)), p.text);
      assert.ok(linked(x, p.about), JSON.stringify(p.about));
      assert.ok(p.clubs.every((id) => x.clubOf(l, id)));
      if (p.meme) memes.add(p.meme.kind);
      // What was said about a game stays said.
      if (p.gameId) {
        if (said.has(p.id)) assert.equal(p.text, said.get(p.id));
        said.set(p.id, p.text);
        const [a, b] = [...l.schedule, ...l.affiliate.schedule].find((g) => g.id === p.gameId)
          .result.score;
        const shown = p.text.match(/(\d+)–(\d+)/);
        if (shown && !p.meme)
          assert.deepEqual([+shown[1], +shown[2]].sort(), [a, b].sort(), p.text);
      }
    }
    for (const s of line) {
      assert.ok(s.name && s.items.length);
      assert.equal(new Set(s.items.map((y) => y.id)).size, s.items.length);
      assert.ok(s.items.every((y) => linked(x, y.about)));
    }
    l = (await x.advance(l, quickEngine, "week")).league;
    if (x.blocker(l)) l = x.assistantRoster(l);
  }
  assert.ok(seen > 200);
  assert.ok(memes.size >= 3, [...memes].join());
});
test("no account carries a joke about a suspension", async () => {
  const x = await load(),
    l = small(x),
    p = Object.values(l.players).find((q) => q.clubId === l.user);
  x.logMove(l, "Suspension", `${p.name}, 2 games for boarding`, l.user);
  const post = x.feed(l).find((q) => q.text.includes(p.name));
  assert.equal(post.who.kind, "League");
  assert.equal(post.text, `Suspension: ${p.name}, 2 games for boarding.`);
  assert.deepEqual(post.replies, []);
});
test("without a scoop the insider only talks about the user's trade block", async () => {
  const x = await load(),
    l = small(x),
    p = x.roster(l, l.user)[0];
  l.block = [p.id];
  const rumours = x.feed(l).filter((q) => q.rumour);
  assert.deepEqual(
    rumours.map((q) => q.playerId),
    [p.id],
  );
  assert.equal(x.lastMonday("2027-01-13"), "2027-01-11");
  assert.equal(x.lastMonday("2027-01-11"), "2027-01-11");
});

// #229. Only public decisions and dated box scores belong on the wall.
const game = (l, id, order, finish = "REG", shots = [25, 30]) => {
  const [home, away] = [l.user, l.clubs.find((c) => c.id !== l.user).id];
  const goals = [...order].map((side, i) => ({
    clubId: side === "H" ? home : away,
    player: "scorer" + i,
    period: 1,
    clock: i,
    assists: [],
  }));
  return {
    id,
    home,
    away,
    date: l.date,
    result: {
      goals,
      score: [home, away].map((c) => goals.filter((x) => x.clubId === c).length),
      finish,
      shots,
    },
  };
};

test("#229 team stops, scores, lead margins and game links use the dated result", async () => {
  const x = await load(),
    l = small(x);
  assert.equal(new Set(x.regulars.map((v) => v.handle)).size, 25);
  const g = game(l, "big-night", "HAH", "OT", [20, 51]);
  l.schedule = [g];
  let post = x.feed(l).find((p) => p.graphic?.kind === "wall");
  assert.equal(post.gameId, g.id);
  assert.deepEqual(post.graphic, { kind: "wall", shots: 51, goals: 1, clubId: g.home });
  assert.match(post.replies[0].text, /50 stops on 51 shots.*98\.0%/);
  assert.equal(post.playerId, undefined);
  g.result.shots = [20, 35];
  post = x.feed(l).find((p) => p.graphic?.kind === "final");
  assert.equal(post.graphic.finish, "Overtime");
  assert.deepEqual(post.graphic.rows, [
    { clubId: g.home, goals: 2, shots: 20 },
    { clubId: g.away, goals: 1, shots: 35 },
  ]);
  l.schedule = [game(l, "swing", "HHAAA")];
  post = x.feed(l).find((p) => p.graphic?.kind === "lead");
  assert.deepEqual(post.graphic, { kind: "lead", peak: 2, final: -1, clubId: l.user });
  const old = x.feed(l);
  g.date = x.addDays(l.date, 1);
  l.schedule.push(g);
  assert.deepEqual(x.feed(l), old);
});
test("#229 a prospect’s season first belongs to the right level and only happens once", async () => {
  const x = await load(),
    l = small(x),
    p = x.roster(l, l.user)[0];
  p.drafted = { year: l.season - 1, clubId: l.user, round: 1, overall: 4 };
  const early = game(l, "a-first", "H"),
    later = game(l, "a-later", "H");
  early.date = x.addDays(l.date, -5);
  for (const g of [early, later]) g.result.goals[0].player = p.id;
  l.affiliate.schedule = [later, early];
  const first = x.feed(l).filter((p) => p.id.startsWith("first"));
  assert.equal(first.length, 1);
  assert.equal(first[0].gameId, early.id);
  assert.match(first[0].text, /First AHL goal of the season/);
  assert.equal(first[0].playerId, p.id);
  early.date = x.addDays(l.date, -50);
  assert.ok(!x.feed(l).some((p) => p.id.startsWith("first")));
  l.schedule = [{ ...later, id: "top" }];
  assert.equal(x.feed(l).find((p) => p.id.startsWith("firstLeague")).gameId, "top");
});
test("#229 repeat discipline is official only, medical mail stays private, rumours end on confirmation", async () => {
  const x = await load(),
    l = small(x),
    p = x.roster(l, l.user)[0],
    to = l.clubs.find((c) => c.id !== l.user);
  x.tell(l, "Injury", p.name + " is hurt", "Private recovery details", p.id);
  x.logMove(l, "Suspension", p.name + ", 2 games for boarding", l.user);
  x.logMove(l, "Suspension", p.name + ", 4 games for boarding", l.user);
  const posts = x.feed(l);
  assert.doesNotMatch(JSON.stringify(posts), /Private recovery details|is hurt/);
  const notices = posts.filter((q) => q.text.startsWith("Suspension:"));
  assert.ok(
    notices.every((q) => !q.playerId),
    "Namesakes must not be linked arbitrarily",
  );
  assert.equal(notices.length, 2);
  assert.ok(
    notices.every((q) => q.who.kind === "League" && !q.replies.length && !q.meme && !q.graphic),
  );
  l.rumors = [
    {
      kind: "shopped",
      why: "The club is rebuilding",
      date: l.date,
      playerId: p.id,
      clubId: l.user,
      end: { how: "traded", to: to.id, date: x.addDays(l.date, 1) },
    },
  ];
  const whisper = x.feed(l).find((q) => q.rumour);
  assert.ok(whisper);
  assert.ok(!x.feed(l).some((q) => q.id.startsWith("told-")));
  l.date = x.addDays(l.date, 1);
  const confirmed = x.feed(l).find((q) => q.id.startsWith("told-"));
  assert.ok(!confirmed.rumour);
  assert.equal(confirmed.who.handle, whisper.who.handle);
  assert.deepEqual(confirmed.clubs, [to.id, l.user]);
  assert.ok(!x.feed(l).some((q) => q.id.startsWith("echo-")));
});
test("#229 a recall, a contract and a reunion use the public transaction history", async () => {
  const x = await load(),
    l = small(x),
    p = x.roster(l, l.user)[0],
    c = x.clubOf(l, l.user),
    to = l.clubs.find((c) => c.id !== l.user);
  p.name = "Ellis Prospectson";
  p.career = [{ season: l.season - 1, clubId: to.id, gp: 2 }];
  x.logMove(l, "Recall", p.name + " recalled", l.user);
  x.logMove(l, "Signing", p.name + ", 4 years at $3M", l.user);
  x.logMove(
    l,
    "Trade",
    c.short + " send " + p.name + " to " + to.short + " for a pick",
    l.user,
    to.id,
  );
  const before = x.feed(l);
  assert.equal(
    before.find((q) => q.id.startsWith("Recall-")).replies[0].who.handle,
    "@CoachSeat14",
  );
  assert.equal(
    before.find((q) => q.id.startsWith("Signing-")).replies[0].who.handle,
    "@TermSheetIce",
  );
  const trade = before.find((q) => q.id.startsWith("Trade-"));
  assert.match(trade.replies[0].text, /Welcome back/);
  assert.equal(trade.about.tab, "Log");
  p.clubId = to.id;
  assert.deepEqual(x.feed(l), before);
});
test("#229 club accounts have local addresses and only public trade notices reach the feed", async () => {
  const x = await load(),
    l = small(x);
  const [a, b] = l.clubs.filter((c) => c.id !== l.user);
  b.city = a.city;
  assert.equal(x.fanVoice(a, 0).name, x.fanVoice(b, 0).name);
  assert.notEqual(x.fanVoice(a, 0).handle, x.fanVoice(b, 0).handle);
  assert.equal(x.clubVoice(a).handle, "@" + a.short + ".club");
  const p = x.roster(l, a.id)[0],
    title = p.name + " asks " + a.short + " for a trade";
  const requests = () => x.feed(l).filter((q) => q.id.startsWith("asks-"));
  x.tell(l, "Injury", title, "Private medical note", p.id);
  x.tell(l, "Trade", p.name + " asks for a trade", "Private request", p.id);
  assert.equal(requests().length, 0);
  x.tell(l, "Trade", title, "Private reason", p.id);
  assert.equal(requests().length, 1);
  assert.doesNotMatch(JSON.stringify(requests()), /Private/);
});
test("playtest: Social resolves every unambiguous name in the text and keeps ambiguous names plain", async () => {
  const x = await load(),
    l = small(x);
  const { socialMentions } = await import(sim + "franchise/socialMentions.mts");
  const club = x.clubOf(l, l.user),
    [first, second, duplicate] = x.roster(l, l.user);
  first.name = "Sébastien St. James";
  second.name = "Mika O’Dell";
  duplicate.name = "Mika O’Dell";
  const coach = l.staff.find((s) => s.clubId === club.id && s.role === "Head coach");
  coach.name = "Avery North";
  const mentions = socialMentions(l);
  const caption = `${first.name}2, ${first.name}, ${second.name}, ${coach.name} and ${x.clubName(club)}.`;
  const parts = mentions(caption, [club.id]);
  assert.equal(parts.map((p) => p.text).join(""), caption);
  assert.deepEqual(
    parts.filter((p) => p.target).map((p) => [p.text, p.target]),
    [
      [first.name, { kind: "player", id: first.id }],
      [coach.name, { kind: "club", id: club.id }],
      [x.clubName(club), { kind: "club", id: club.id }],
    ],
  );

  const otherCoach = l.staff.find((s) => s.clubId !== club.id && s.role === "Head coach");
  otherCoach.name = coach.name;
  x.logMove(l, "Staff", coach.name + " hired as head coach", club.id);
  const hire = x.feed(l).find((p) => p.id.startsWith("Staff-"));
  assert.deepEqual(
    socialMentions(l)(hire.text, hire.clubs, hire.mentions).find((p) => p.text === coach.name)
      .target,
    { kind: "club", id: club.id },
  );
});

test("playtest: Social trade and signing text resolves receipt namesakes in display order", async () => {
  const x = await load(),
    l = small(x);
  const { socialMentions } = await import(sim + "franchise/socialMentions.mts");
  const from = x.clubOf(l, l.user),
    to = l.clubs.find((c) => c.id !== l.user);
  const first = x.roster(l, from.id)[0],
    second = x.roster(l, to.id)[0];
  first.name = second.name = "Alex Namesake";
  const copy = `${from.short} send ${first.name} to ${to.short} for ${second.name}`;
  // Find a seeded wording that includes both sides. Some existing posts mention only the outgoing side.
  let trade;
  for (let day = 0; day < 7; day++) {
    l.moves = [];
    l.date = x.addDays(l.date, 1);
    x.logPlayers(l, [first, second], "Trade", copy, from.id, to.id);
    trade = x.feed(l).find((p) => p.id.startsWith("Trade-"));
    if (trade?.mentions?.length === 2) break;
  }
  assert.deepEqual(
    trade.mentions.map((m) => m.target.id),
    [first.id, second.id],
  );
  let mentions = socialMentions(l);
  const playersIn = (text, clubs, explicit) =>
    mentions(text, clubs, explicit)
      .filter((p) => p.target?.kind === "player")
      .map((p) => p.target.id);
  assert.deepEqual(playersIn(trade.text, trade.clubs, trade.mentions), [first.id, second.id]);
  assert.deepEqual(playersIn(trade.text, trade.clubs), [], "legacy namesakes are ambiguous");

  x.logPlayers(l, second, "Signing", second.name + ", 4 years at $9M", to.id);
  const [name, , receiptMentions] = x.feed(l).find((p) => p.meme?.kind === "receipt").meme.rows[0];
  assert.deepEqual(playersIn(name, [to.id], receiptMentions), [second.id]);

  delete l.players[first.id];
  mentions = socialMentions(l);
  assert.deepEqual(playersIn(trade.text, trade.clubs, trade.mentions), [second.id]);
  const parts = mentions(trade.text, trade.clubs, trade.mentions).filter((p) => p.text === name);
  assert.equal(parts[0].target, undefined, "a missing historical player never links to a namesake");
  assert.equal(parts[1].target.id, second.id);
});

test("playtest: Social hat-trick graphics and milestone replies link to the goal scorer's ID", async () => {
  const x = await load(),
    l = small(x);
  const { socialMentions } = await import(sim + "franchise/socialMentions.mts");
  const [scorer, namesake] = x.roster(l, l.user);
  scorer.name = namesake.name = "Alex Namesake";
  scorer.drafted = { year: l.season - 1, clubId: l.user, round: 1, overall: 4 };
  const g = game(l, "namesake-hat", "HHHA");
  for (const goal of g.result.goals) if (goal.clubId === l.user) goal.player = scorer.id;
  l.schedule = [g];
  l.affiliate.schedule = [game(l, "namesake-first", "H")];
  l.affiliate.schedule[0].result.goals[0].player = namesake.id;
  namesake.drafted = scorer.drafted;
  const post = x.feed(l).find((p) => p.id === "hat-" + g.id);
  const [name, , graphicMentions] = post.meme.rows[0];
  const mentions = socialMentions(l);
  assert.equal(mentions(name, post.clubs, graphicMentions)[0].target.id, scorer.id);
  const milestone = x.feed(l).find((p) => p.id.startsWith("firstAHL"));
  const reply = milestone.replies.find((r) => r.text.includes(name));
  assert.equal(
    mentions(reply.text, milestone.clubs, reply.mentions).find((p) => p.target).target.id,
    namesake.id,
  );
});

test("playtest: hot takes vary with the seed and reference completed weekly results", async () => {
  const x = await load();
  const { quickEngine } = await import("../../scripts/quick.mjs");
  const texts = new Set();
  for (const seed of [7, 11, 29]) {
    let l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
    for (let week = 0; week < 13; week++) {
      l = (await x.advance(l, quickEngine, "week")).league;
      if (x.blocker(l)) l = x.assistantRoster(l);
      for (const post of x.feed(l).filter((p) => p.id.startsWith("bait-"))) {
        texts.add(post.text);
        if (post.gameId) {
          const g = l.schedule.find((g) => g.id === post.gameId);
          assert.ok(g.result && g.date < x.lastMonday(post.date));
          assert.deepEqual([...post.clubs].sort(), [g.home, g.away].sort());
          if (post.playerId)
            assert.ok(g.result.goals.filter((g) => g.player === post.playerId).length >= 2);
        }
      }
    }
  }
  assert.ok(texts.size >= 8, [...texts].join("\n"));
  assert.ok([...texts].some((t) => t.includes("offensive-zone") || t.includes("power play")));
  assert.ok(
    [...texts].some(
      (t) => t.includes("round one") || t.includes("last place") || t.includes("per game"),
    ),
  );
});

test("draft watch needs two filed seasons, a real selection and no hidden grade", async () => {
  const x = await load(),
    l = small(x),
    p = Object.values(l.players)[0];
  l.date = x.seasonDates(l.season).draft;
  const line = (s) => [
    s,
    "cju",
    "HC Lipnik Vlci",
    Array.from({ length: 30 }, (_, i) => 120 + i),
    [20, 25],
  ];
  Object.assign(p, {
    position: "RW",
    birth: l.season - 17 + "-01-01",
    drafted: null,
    appearances: [line(l.season - 1), line(l.season)],
  });
  const posts = (day = l) => x.feed(day).filter((d) => d.id.startsWith("draft-watch-"));
  assert.deepEqual(posts(), []);
  p.drafted = { year: l.season + 1, clubId: l.user, round: 1, overall: 9 };
  const shown = posts();
  assert.equal(shown.length, 1);
  assert.equal(shown[0].playerId, p.id);
  assert.match(shown[0].text, /45 points in 30 games/);
  p.potential = 1;
  assert.deepEqual(posts(JSON.parse(JSON.stringify(l))), shown);
  p.appearances[0][4] = [20, 24];
  assert.deepEqual(posts(), []);
  p.appearances[0].pop();
  assert.deepEqual(posts(), []);
  p.appearances[0] = line(l.season - 1);
  p.appearances[1][1] = "unrelated";
  assert.deepEqual(posts(), []);
  p.appearances[1] = line(l.season);
  p.estimatedBirth = true;
  assert.deepEqual(posts(), []);
});
