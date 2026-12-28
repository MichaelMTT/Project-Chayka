const test = require("node:test");
const assert = require("node:assert/strict");

const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["advice", "core", "create", "digest", "lines", "medical", "subjects"].map(
        (n) => import(`../../src/renderer/sim/franchise/${n}.mts`),
      ),
    )),
  );
const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const news = (p, id, date, suffix, read = false) => ({
  id,
  date,
  read,
  kind: "Injury",
  title: `${p.name} ${suffix}`,
  body: "Update.",
  playerId: p.id,
});

test("the Home report groups routine messages by Monday, keeps their newest place and tracks unread", async () => {
  const x = await load();
  const l = league(x);
  l.date = "2026-12-15";
  const [a, b, c] = x.roster(l, l.user);
  a.name = "Ari Sandell";
  b.name = "Kai Sandell";
  c.name = "Luca Gagne";
  const leagueNews = { id: 9, date: l.date, kind: "League", title: "League news", body: "" };
  const clubNews = { ...leagueNews, id: 6, kind: "Club", title: "Club news" };
  l.news = [
    leagueNews,
    news(c, 8, "2026-12-14", "is healthy", true),
    news(a, 7, "2026-12-13", "is healthy", true),
    clubNews,
    news(b, 5, "2026-12-08", "needs more time"),
    news(c, 4, "2026-12-07", "is hurt", true),
    news(a, 3, "2026-12-06", "is healthy", true),
    news(b, 2, "2026-12-03", "is healthy", true),
  ];
  const before = structuredClone(l);
  const [single, report, club, previous] = x.digest(l);
  assert.equal(single, l.news[1]);
  assert.equal(club, clubNews);
  assert.equal(report.id, 7);
  assert.equal(report.date, "2026-12-13");
  assert.equal(report.title, "Medical report, week of Dec 7");
  assert.equal(report.body, "Healthy: Ari Sandell. Needs more time: Kai Sandell. Hurt: Gagne.");
  assert.deepEqual(report.messageIds, [7, 5, 4]);
  assert.equal(report.read, false);
  assert.equal(previous.title, "Medical report, week of Nov 30");
  assert.equal(previous.read, true);
  assert.deepEqual(x.subjectOf(l, report), { kind: "page", page: "Roster", tab: "Injuries" });
  assert.deepEqual(l, before);
  const opened = {
    ...l,
    news: l.news.map((n) => (report.messageIds.includes(n.id) ? { ...n, read: true } : n)),
  };
  assert.equal(x.digest(opened)[1].read, true);
  assert.deepEqual(
    opened.news.filter((n) => !n.read).map((n) => n.id),
    [9, 6],
  );
});

test("a lineup injury expected to last more than a week stays separate with saved or best lines", async () => {
  const x = await load();
  const l = league(x);
  l.date = "2026-12-09";
  const club = x.clubOf(l, l.user);
  const saved = x.bestLines(l, club);
  const starter = l.players[saved.goalies[0]];
  const [a, b, scratch] = x.roster(l, l.user, "minors");
  const hurt = (p, days) => {
    p.injury = { until: x.addDays(l.date, days), days, description: "Broken hand" };
  };
  hurt(starter, 60);
  hurt(scratch, 60);
  assert.ok(x.medical(l, starter).main.days > 7);
  l.news = [
    news(starter, 4, l.date, "is hurt"),
    news(scratch, 3, l.date, "is hurt"),
    news(a, 2, l.date, "is healthy"),
    news(b, 1, l.date, "needs more time"),
  ];
  for (const lines of [saved, null]) {
    club.lines = lines;
    const list = x.digest(l);
    assert.equal(list[0], l.news[0]);
    assert.deepEqual(list[1].messageIds, [3, 2, 1]);
  }
  hurt(starter, 2);
  assert.ok(x.medical(l, starter).main.days <= 7);
  assert.deepEqual(x.digest(l)[0].messageIds, [4, 3, 2, 1]);
});

const hurtForLong = (x, l, p) => {
  p.injury = { until: x.addDays(l.date, 60), days: 60, description: "Broken hand" };
  assert.ok(x.medical(l, p).main.days > 7);
};

test("J29.2 keeps a long-term injury to a dressed replacement separate", async () => {
  const x = await load();
  const l = league(x);
  const club = x.clubOf(l, l.user);
  club.lines = x.bestLines(l, club);
  const starter = l.players[club.lines.forwards[0][1]];
  hurtForLong(x, l, starter);
  const [id] = x.repairLines(l, club).changed;
  const replacement = l.players[id];
  assert.ok(x.lineupSpot(x.repairLines(l, club).lines, id));
  assert.equal(x.lineupSpot(club.lines, id), undefined);
  hurtForLong(x, l, replacement);
  const [a, b] = x.roster(l, l.user, "minors");
  l.news = [
    news(replacement, 3, l.date, "is hurt"),
    news(a, 2, l.date, "is healthy"),
    news(b, 1, l.date, "needs more time"),
  ];
  const [single, report] = x.digest(l);
  assert.equal(single, l.news[0]);
  assert.deepEqual(report.messageIds, [2, 1]);
});

test("J29.3 only the current injury can stand alone, ordered by date and id", async () => {
  const x = await load();
  const l = league(x);
  l.date = "2026-12-09";
  const p = l.players[x.bestLines(l, x.clubOf(l, l.user)).goalies[0]];
  const [other] = x.roster(l, l.user, "minors");
  hurtForLong(x, l, p);
  const old = news(p, 10, "2026-12-08", "is hurt");
  const routine = news(other, 1, l.date, "needs more time");
  for (const newest of [news(p, 2, l.date, "is healthy"), news(p, 11, old.date, "is hurt")]) {
    l.news = [old, routine, newest];
    const rows = x.digest(l);
    const report = rows.find((n) => n.messageIds);
    assert.ok(report.messageIds.includes(old.id));
    assert.deepEqual(
      rows.filter((n) => !n.messageIds),
      newest.id === 11 ? [newest] : [],
    );
  }
});

test("J29.4 lists a player once per week under their newest update and keeps all message ids", async () => {
  const x = await load();
  const l = league(x);
  const [a, b] = x.roster(l, l.user);
  a.name = "Ari Sandell";
  b.name = "Kai Sandell";
  l.news = [
    news(a, 3, "2026-12-09", "needs more time", true),
    news(a, 4, "2026-12-09", "is healthy", true),
    news(b, 2, "2026-12-08", "is hurt", true),
    news(a, 5, "2026-12-07", "is hurt"),
  ];
  const [report] = x.digest(l);
  assert.equal(report.id, 4);
  assert.equal(report.body, "Healthy: Ari Sandell. Hurt: Kai Sandell.");
  assert.equal(report.read, false);
  assert.deepEqual(report.messageIds, [3, 4, 2, 5]);
});
