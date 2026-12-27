// J19: records, seasons, retired numbers, old drafts and playoff rivalries, and little of it saved.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "records", "season", "storage", "legacy", "subjects"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const small = (x, seed) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed });
/** A finished season of made-up games: every goal by one player, assisted by another */
function played(x, l, scorer, helper) {
  const a = l.players[scorer].clubId;
  for (const g of l.schedule) {
    if (g.home !== a) continue;
    const goalie = Object.values(l.players).find((p) => p.clubId === a && p.position === "G");
    g.result = {
      score: [1, 0],
      finish: "REG",
      shots: [1, 1],
      engine: "test",
      preview: false,
      goals: [{ player: scorer, clubId: a, period: 1, clock: 1, assists: [helper] }],
      stars: [],
      byPeriod: [[1], [0]],
      goalies: [goalie.id, "none"],
    };
  }
  const games = l.schedule.filter((g) => g.result).length;
  for (const id of [scorer, helper]) {
    const s = x.blank(l.season, false, l.players[id].clubId);
    Object.assign(s, { gp: games, g: id === scorer ? games : 0, a: id === helper ? games : 0 });
    l.stats[id] = s;
  }
  l.history.unshift({ year: l.season, awards: [], standings: [] });
  return games;
}

test("a record holds only what a player did for the club, and a career adds up", async () => {
  const x = await load(),
    l = small(x, 3),
    [one, two] = Object.values(l.players).filter(
      (p) => p.clubId === l.clubs[1].id && p.position !== "G",
    ),
    club = one.clubId,
    n = played(x, l, one.id, two.id);
  // Traded on the last day: the season stays with the old club.
  one.clubId = l.clubs[2].id;
  l.stats[one.id].clubId = one.clubId;
  x.fileSeason(l);
  const book = l.legacy.records[club];
  assert.deepEqual(book.season.g[0], {
    id: one.id,
    name: one.name,
    from: l.season,
    to: l.season,
    value: n,
  });
  assert.equal(book.season.a[0].id, two.id);
  assert.ok(book.season.w[0].value === n);
  assert.ok(!l.legacy.records[one.clubId].season.g, "no goal for the new club");
  one.clubId = club;
  l.season++;
  x.fileSeason(l);
  assert.equal(l.legacy.records[club].career.g.length, 1, "one line for each player");
  assert.equal(l.legacy.records[club].career.g[0].value, 2 * n);
  assert.equal(l.legacy.records[club].season.g.length, 2);
});
test("a star with many seasons for one club has a number retired, and nobody wears it again", async () => {
  const x = await load(),
    l = small(x, 5),
    star = (clubId) => {
      const p = Object.values(l.players).find(
        (q) => q.clubId === clubId && q.status === "club" && x.overall(q) >= 86,
      );
      Object.assign(p, {
        served: { [clubId]: { n: 9, from: l.season - 8, g: 200, a: 300, w: 0, no: p.number } },
      });
      Object.assign(p, { status: "retired", clubId: null, contract: null });
      return p;
    };
  const theirs = star(l.clubs.find((c) => c.id !== l.user).id),
    mine = star(l.user),
    usual = Object.values(l.players).find((p) => p.status === "club" && x.overall(p) < 78);
  usual.served = { [usual.clubId]: { n: 12, from: 2015, g: 9, a: 9, w: 0, no: usual.number } };
  Object.assign(usual, { status: "retired", clubId: null, contract: null });
  x.honour(l);
  assert.deepEqual(l.legacy.numbers.map((n) => n.id).sort(), [theirs.id, mine.id].sort());
  assert.ok(!theirs.served, "nothing more is kept on the player");
  const note = l.news.find((n) => n.title === `Retire number ${mine.number}?`);
  assert.deepEqual(x.subjectOf(l, note), { kind: "page", page: "League", tab: "History" });
  // Until the user decides, the number is in use.
  const next = Object.values(l.players).find((p) => p.clubId === l.user && p.status === "club");
  next.number = mine.number;
  x.keepNumbers(l);
  assert.equal(next.number, mine.number);
  const yes = x.decideNumber(l, mine.id, true);
  assert.notEqual(yes.players[next.id].number, mine.number);
  assert.throws(() => x.decideNumber(yes, mine.id, true), /nothing to decide/);
  const no = x.decideNumber(l, mine.id, false);
  assert.equal(no.players[next.id].number, mine.number);
  assert.equal(no.legacy.numbers.length, 1);
});
test("two clubs that meet twice are rivals, whoever had the better seed", async () => {
  const x = await load(),
    l = small(x, 2),
    [a, b, c] = l.clubs.map((k) => k.id).sort();
  const s = (clubs, wins) => ({ round: 1, clubs, wins });
  l.history = [
    { year: 2028, series: [s([b, a], [4, 2])] },
    { year: 2027, series: [s([a, b], [4, 0]), s([a, c], [4, 1])] },
    { year: 2026, series: [s([a, b], [1, 4])] },
    { year: 2025 },
  ];
  assert.deepEqual(x.rivalries(l), [{ clubs: [a, b], met: 3, won: [1, 2], last: 2028 }]);
});
test("after ten seasons every page has content, and the save stays small", async () => {
  const x = await load(),
    { quickEngine } = await import("../../scripts/quick.mjs");
  let l = small(x, 11);
  for (let i = 0; i < 400 && l.history.length < 10; i++) {
    l = (await x.advance(l, quickEngine, l.phase === "Free agency" ? "week" : "month")).league;
    if (l.draft) l = (await import(f + "scouting.mts")).runDraft(l, true);
    else if (x.blocker(l)) {
      l = x.assistantRoster(l);
      x.fitCap(l, l.user, (p) => x.waive(l, p));
    }
  }
  assert.equal(l.history.length, 10);
  for (const h of l.history) {
    assert.equal(h.leaders.length, 10);
    assert.equal(h.series.length, 3);
  }
  for (const c of l.clubs)
    for (const kind of ["season", "career"])
      for (const k of x.recordKeys) assert.ok(l.legacy.records[c.id][kind][k].length, c.id + k);
  assert.ok(l.legacy.numbers.length, "a number was retired");
  assert.ok(x.rivalries(l).length);
  const [last] = x.oldDrafts(l),
    again = x.redraft(l, last);
  assert.ok(again.length > 5);
  assert.ok(again.some((r, i) => r.p.drafted.overall !== i + 1));
  const bare = structuredClone(l);
  delete bare.legacy;
  for (const h of bare.history) {
    delete h.series;
    delete h.leaders;
  }
  for (const p of Object.values(bare.players)) delete p.served;
  const size = (v) => JSON.stringify(v).length;
  assert.ok(size(l) / size(bare) < 1.05, `${size(l)} against ${size(bare)}`);
  x.checkLeague(JSON.parse(JSON.stringify(l)));
});
