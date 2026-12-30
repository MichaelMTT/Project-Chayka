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
        const [a, b] = l.schedule.find((g) => g.id === p.gameId).result.score;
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
