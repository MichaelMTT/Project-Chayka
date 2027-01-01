const test = require("node:test");
const assert = require("node:assert/strict");
const root = "../../src/renderer/sim/";
async function fixture() {
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "franchise/create",
        "franchise/season",
        "franchise/core",
        "franchise/records",
        "franchise/recordBook",
        "franchise/storage",
        "franchise/lines",
        "engine/contract",
        "engine/liveEngine",
      ].map((f) => import(root + f + ".mts")),
    )),
  );
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed: 3 });
  const home = l.user,
    away = l.clubs.find((c) => c.id !== home).id;
  const [p, q] = x.roster(l, home).filter((a) => a.position !== "G");
  const [gh, ga] = [home, away].map((c) => x.roster(l, c).find((a) => a.position === "G"));
  let n = 0;
  function play(scorer, goals, po = false, relief = false, seconds = 900) {
    const date = (l.date = x.addDays(l.date, 1));
    const game = { id: "event" + ++n, home, away, date, ...(po && { series: "cup" }) };
    const side = scorer.clubId === home ? "home" : "away";
    const players = {
      [scorer.id]: { ...x.emptyStats(), toi: seconds, g: goals },
      [gh.id]: { ...x.emptyStats(), toi: 3600, sa: 42, ga: side === "home" ? 0 : goals },
      [ga.id]: { ...x.emptyStats(), toi: 3600, sa: 32, ga: side === "home" ? goals : 0 },
    };
    if (relief)
      players[x.roster(l, home).find((t) => t.position === "G" && t.id !== gh.id).id] = {
        ...x.emptyStats(),
        toi: 12,
      };
    const r = {
      matchId: game.id,
      score: side === "home" ? [goals, 0] : [0, goals],
      finish: "REG",
      engine: { id: "fixture", version: "1" },
      final: { goalies: [gh.id, ga.id], teams: [{ shots: 32 }, { shots: 42 }], players },
      events: Array.from({ length: goals }, () => ({ type: "goal", side, player: scorer.id })),
      injuries: [],
    };
    const finish = x.beforeRecords(l, game, r);
    x.fileGame(l, game, r, () => date);
    finish();
    l.schedule.push(game);
    return game;
  }
  const marks = (club, span, k, po = false) =>
    x.recordBook(l, club, span, po).rows.find((row) => row.key === k).marks;
  return { x, l, home, away, p, q, gh, play, marks };
}
test("one league season, both sides of a trade, separate playoff book and goalie decisions", async () => {
  const { l, home, away, p, q, gh, play, marks } = await fixture();
  play(p, 2);
  play(q, 2, false, true);
  assert.equal(marks(home, "game", "sv")[0].value, 42);
  assert.equal(marks(home, "season", "so")[0].value, 1);
  assert.equal(marks(home, "season", "w")[0].value, 2);
  assert.equal(marks(home, "season", "w")[0].id, gh.id);
  p.clubId = away;
  play(p, 3);
  play(p, 1, true);
  assert.equal(marks(null, "season", "points")[0].value, 5);
  assert.equal(marks(null, "season", "points")[0].clubId, undefined);
  assert.equal(marks(home, "career", "g").find((t) => t.id === p.id).value, 2);
  assert.equal(marks(away, "career", "g")[0].value, 3);
  assert.equal(marks(away, "career", "gp", true)[0].value, 1);
  assert.equal(marks(null, "career", "gp").find((t) => t.id === p.id).value, 2);
  assert.equal(marks(null, "game", "g")[0].clubId, away);
  assert.equal(
    l.recordBook.events.filter((e) => e.kind === "broken" && e.scope === "league").length,
    1,
  );
});
test("significant ties, broken records and career crossings survive reload, one inbox item per game", async () => {
  const { l, x, p, q, play, home, marks } = await fixture();
  p.career.push({ ...x.blank(l.season - 1, false, home), gp: 99, g: 50, a: 49 });
  l.history.push({ year: l.season - 1 });
  const serial = l.serial,
    rng = l.rng;
  const g = play(p, 3);
  play(q, 3);
  play(q, 4);
  assert.equal(l.serial, serial);
  assert.equal(l.rng, rng);
  assert.equal(l.recordBook.events.filter((e) => e.kind === "milestone").length, 2);
  assert.equal(l.news.filter((n) => n.title === "Career milestone").length, 1);
  assert.ok(l.recordBook.events.some((e) => e.kind === "tied" && e.playerId === q.id));
  assert.equal(marks(null, "game", "g")[0].value, 4);
  assert.equal(marks(null, "game", "g").length, 3);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(saved.recordBook, l.recordBook);
  assert.throws(
    () =>
      x.recordGame(
        saved,
        saved.schedule.find((a) => a.id === g.id),
        { matchId: g.id, final: { players: {} } },
      ),
    /already/,
  );
  assert.deepEqual(saved.recordBook, l.recordBook);
});
test("actual watched result is filed once, original league and report untouched", async () => {
  const { l, x } = await fixture();
  const g = l.schedule.find((a) => [a.home, a.away].includes(l.user));
  l.date = g.date;
  const setup = x.setupFor(l, g),
    r = await x.liveEngine.result(setup),
    before = structuredClone(r);
  const next = x.recordWatched(l, g.id, r, setup);
  assert.deepEqual(r, before);
  assert.equal(l.recordBook, undefined);
  assert.ok(next.recordBook);
  assert.equal(next.recordBook.partial, false);
  assert.equal(
    x.recordBook(next, null, "career", false).rows.find((t) => t.key === "gp").marks.length,
    Object.values(r.final.players).filter((s) => s.toi).length,
  );
  assert.throws(() => x.recordWatched(next, g.id, r, setup), /already/);
});
test("old saves split regular scoring by game without inventing club appearances or generating old news", async () => {
  const { l, x, p, play, home, away, marks } = await fixture();
  play(p, 1);
  p.clubId = away;
  play(p, 2);
  delete l.recordBook;
  const prior = JSON.stringify(l);
  assert.equal(marks(home, "season", "g")[0].value, 1);
  assert.equal(marks(away, "season", "g")[0].value, 2);
  assert.equal(marks(home, "career", "gp").length, 0);
  assert.equal(marks(null, "career", "gp")[0].value, 2);
  assert.match(x.recordBook(l, home, "game", false).coverage, /Partial/);
  assert.equal(JSON.stringify(l), prior);
  play(p, 1);
  assert.equal(marks(away, "career", "g")[0].value, 3);
  assert.equal(marks(null, "career", "g")[0].value, 4);
});
test("season resets, career carries forward and milestones never repeat", async () => {
  const { l, x, p, play, home, marks } = await fixture();
  play(p, 2);
  for (const [id, line] of Object.entries(l.stats)) l.players[id].career.push(line);
  l.stats = {};
  l.season++;
  l.date = x.addDays(l.date, 365);
  play(p, 3);
  assert.deepEqual(
    marks(home, "season", "g").map((m) => m.value),
    [3, 2],
  );
  assert.equal(marks(null, "career", "g")[0].value, 5);
  assert.equal(marks(home, "career", "g")[0].value, 5);
  assert.ok(
    l.recordBook.events.some((e) => e.text.includes("single-season") && e.kind === "broken"),
  );
});
test("499 plus two goals clears a 500 franchise and league high in one official story on this timeline", async () => {
  const { l, x, p, q, play, home, away, marks } = await fixture();
  const { feed } = await import(root + "franchise/social.mts");
  for (const [player, g] of [
    [p, 499],
    [q, 500],
  ]) {
    player.career.push({ ...x.blank(l.season - 1, false, home), gp: 750, g, a: 80 });
    player.served = { [home]: { from: l.season - 10, n: 10, g, a: 80, w: 0, no: player.number } };
  }
  l.legacy = {
    numbers: [],
    records: {
      [home]: {
        season: {},
        career: {
          g: [{ id: q.id, name: q.name, value: 500, from: l.season - 10, to: l.season - 1 }],
        },
      },
    },
  };
  const backup = JSON.stringify(l);
  const g = play(p, 2);
  const facts = l.recordBook.events.filter((e) => e.gameId === g.id);
  assert.equal(
    facts.filter((e) => e.kind === "milestone" && e.text.includes("500 regular-season goals"))
      .length,
    1,
  );
  assert.deepEqual(
    facts
      .filter((e) => e.kind === "broken" && e.text.includes("for goals"))
      .map((e) => e.scope)
      .sort(),
    ["club", "league"],
  );
  assert.equal(marks(home, "career", "g")[0].value, 501);
  const get = (state) => feed(state).filter((e) => e.id === "records-" + g.id);
  const posts = get(l);
  assert.equal(posts.length, 1);
  assert.match(posts[0].text, /500 regular-season goals/);
  assert.match(posts[0].text, /501/);
  assert.match(posts[0].text, /franchise/);
  assert.ok(feed(l).filter((e) => e.gameId === g.id).length <= 2);
  assert.deepEqual(get(x.checkLeague(JSON.parse(JSON.stringify(l)))), posts);
  assert.deepEqual(get(x.checkLeague(JSON.parse(backup))), []);
  p.clubId = away;
  assert.deepEqual(get(l)[0].clubs, [home]);
  assert.deepEqual(get(l)[0].text, posts[0].text);
  const damaged = structuredClone(l);
  damaged.recordBook.current = { bad: null };
  assert.throws(() => x.checkLeague(damaged), /record book/);
});

test("record notices keep their IDs across optional plan letters without consuming career IDs", async () => {
  const run = async (plans) => {
    const { l, x, p, q, home, play } = await fixture();
    p.career.push({ ...x.blank(l.season - 1, false, home), gp: 99, g: 50, a: 49 });
    l.history.push({ year: l.season - 1 });
    const serial = l.serial;
    const ids = [];
    for (const [player, goals] of [
      [p, 3],
      [q, 3],
      [q, 4],
    ]) {
      if (plans)
        l.news.unshift({
          id: Math.max(serial, l.news[0]?.id ?? 0) + 1 / 65536,
          date: l.date,
          kind: "Club",
          title: "Review",
          body: "Development",
        });
      const prior = l.news[0]?.id ?? serial;
      play(player, goals);
      assert.ok(l.news[0].id > prior && l.news[0].id < serial + 1);
      ids.push(l.news[0].id);
    }
    assert.equal(l.serial, serial);
    return ids;
  };
  assert.deepEqual(await run(true), await run(false));
});

test("Club stints retain A to B to A, separate playoffs and goalie workloads across reload", async () => {
  const { x, l, home, away, p, gh, play } = await fixture();
  const a = play(p, 2),
    b = play(p, 1);
  p.clubId = away;
  const c = play(p, 3);
  p.clubId = home;
  const d = play(p, 0);
  play(p, 1, true);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(l)));
  const row = saved.stats[p.id];
  assert.deepEqual(
    row.stints.map((r) => r.slice(0, 6)),
    [
      [home, a.date, b.date, 2, 1800, 3],
      [away, c.date, c.date, 1, 900, 3],
      [home, d.date, d.date, 1, 900, 0],
    ],
  );
  assert.equal(row.g, 6);
  assert.equal(saved.playoffStats[p.id].stints.length, 1);
  assert.equal(saved.stats[gh.id].stints[0][7], 168);
  assert.equal(saved.stats[gh.id].stints[0][8], 3);
  const { addLine } = await import("../../src/renderer/sim/franchise/totals.mts");
  const compact = addLine(undefined, row);
  assert.deepEqual(compact.clubs, [home, away]);
  assert.equal(compact.stints, undefined);
  assert.equal(compact.g, 6);
  const broken = structuredClone(saved);
  broken.stats[p.id].stints[0][5]++;
  assert.throws(() => x.checkLeague(broken), /appearance/);
});
test("An upgraded season counts only new appearances in the breakdown", async () => {
  const { x, l, p, play, away } = await fixture();
  play(p, 1);
  delete l.stats[p.id].stints;
  x.checkLeague(JSON.parse(JSON.stringify(l)));
  p.clubId = away;
  const g = play(p, 2);
  const row = x.checkLeague(JSON.parse(JSON.stringify(l))).stats[p.id];
  assert.equal(row.gp, 2);
  assert.equal(row.g, 3);
  assert.deepEqual(row.stints[0].slice(0, 6), [away, g.date, g.date, 1, 900, 2]);
});
test("First senior game separates recorded facts from an assigned scout's follow-up", async () => {
  const { feed } = await import(root + "franchise/social.mts");
  const { watch } = await import(root + "franchise/scoutViews.mts");
  for (const coverage of ["none", "elsewhere", "file"]) {
    const { x, l, p, play, home, away } = await fixture();
    l.date = "2026-10-16";
    p.birth = "2008-04-20";
    p.drafted = { clubId: home, year: l.season, overall: 2, round: 1 };
    const scout = l.staff.find((s) => s.clubId === l.user && s.role === "Scout");
    if (coverage !== "none") watch(l, p, scout.id, 64, 30);
    l.scouting.assigned[scout.id] = coverage === "elsewhere" ? "elsewhere" : p.nation;
    const saved = JSON.stringify([l.serial, l.scouting, p.potential]);
    const g = play(p, 2, false, false, 899.6);
    assert.deepEqual(g.result.debut, { playerId: p.id, clubId: home, seconds: 899.6, points: 2 });
    assert.equal(JSON.stringify([l.serial, l.scouting, p.potential]), saved);
    const posts = (l) => feed(l).filter((r) => r.id === "debut-" + g.id);
    assert.equal(posts(l).length, 1);
    assert.match(posts(l)[0].text, /2 points in 15:00/);
    assert.equal(
      l.news.filter((n) => n.title.startsWith("Prospect Watch")).length,
      Number(coverage === "file"),
    );
    assert.deepEqual(posts(x.checkLeague(JSON.parse(JSON.stringify(l)))), posts(l));
    p.clubId = away;
    assert.equal(play(p, 3).result.debut, undefined);
    assert.equal(posts(l).length, 1);
  }
});
test("No senior debut report from a cameo, routine scoring, older player or playoff", async () => {
  for (const [gp, sec, birth, po] of [
    [2, 23, "2008", false],
    [1, 900, "2008", false],
    [3, 900, "2007", false],
    [2, 900, "2008", true],
  ]) {
    const { l, p, play, home } = await fixture();
    l.date = "2026-10-16";
    p.birth = birth + "-04-20";
    p.drafted = { clubId: home, year: l.season, overall: 3, round: 1 };
    assert.equal(play(p, gp, po, false, sec).result.debut, undefined);
  }
});
