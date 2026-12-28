// The stage of the season on Home, playoff series and the draft lottery.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "season", "events", "scouting", "core"].map((n) => import(f + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
const small = (x, more) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 4, ...more });
async function until(x, l, done, target = "week") {
  for (let i = 0; i < 400 && !done(l); i++) {
    if (x.blocker(l) && !l.draft) l = x.assistantRoster(l);
    l = (await x.advance(l, x.quickEngine, target)).league;
  }
  assert.ok(done(l));
  return l;
}

test("a series lists its games, who leads and who scores", async () => {
  const x = await load();
  let l = await until(x, small(x), (n) => n.phase === "Playoffs");
  const id = l.series[0].id;
  const now = (n) => n.series.find((s) => s.id === id);
  const need = x.needed(l);
  // Before the first game: the games that are sure, and those that may not be needed
  const start = { ...now(l), wins: [0, 0], winner: undefined };
  const empty = { ...l, schedule: l.schedule.filter((g) => !g.series), series: [start] };
  let v = x.seriesView(empty, start);
  assert.equal(v.games.length, l.config.bestOf);
  assert.equal(v.games.filter((g) => !g.maybe).length, need);
  assert.equal(
    x.seriesText(start, (c) => c),
    "Not started",
  );
  l = await until(x, l, (n) => now(n)?.winner || n.phase !== "Playoffs", "day");
  const s = now(l);
  v = x.seriesView(l, s);
  assert.equal(v.games.length, s.wins[0] + s.wins[1]);
  assert.ok(v.games.every((g, i) => g.game.result && g.number === i + 1));
  assert.equal(Math.max(...s.wins), need);
  assert.equal(
    x.seriesText(s, () => "X"),
    `X win ${need}–${Math.min(...s.wins)}`,
  );
  // The goals of the scorers are the goals of the games
  const sum = (side) => v.scorers.filter((p) => p.clubId === s.clubs[side]);
  for (const side of [0, 1])
    assert.equal(
      sum(side).reduce((n, p) => n + p.g, 0),
      v.goals[side],
    );
  // The venues are the ones the calendar used
  v.games.forEach((g, i) => assert.equal(g.home, s.clubs[x.homeIce[l.config.bestOf][i]]));
});

test("a club is alive until it loses a series", async () => {
  const x = await load();
  const l = await until(x, small(x), (n) => n.phase === "Playoffs");
  const s = l.series[0],
    [a, b] = s.clubs;
  s.winner = undefined;
  assert.ok(x.alive(l, a) && x.alive(l, b));
  s.winner = a;
  assert.ok(x.alive(l, a) && !x.alive(l, b));
  const out = l.clubs.find((c) => !l.series.some((q) => q.clubs.includes(c.id))).id;
  assert.equal(x.alive(l, out), false);
});

for (const nhlRules of [false, true])
  test(`the lottery shows the order that was drawn${nhlRules ? ", with NHL rules" : ""}`, async () => {
    const x = await load();
    let l = await until(x, small(x, { nhlRules }), (n) => n.phase === "Draft");
    assert.equal(x.lotteryResult(l), null);
    const field = x.lotteryField(l);
    assert.equal(field.length, 4);
    assert.ok(Math.abs(field.reduce((n, c) => n + c.share, 0) - 1) < 1e-9);
    assert.ok(field.every((c, i) => !i || c.share < field[i - 1].share));
    l = await until(x, l, (n) => n.draft);
    // Nothing gives the first pick away before it is shown
    assert.equal(x.blocker(l).text, "It is draft day.");
    const before = JSON.stringify(l);
    const r = x.lotteryResult(l);
    assert.deepEqual(
      r.map((p) => p.clubId),
      l.draft.order.slice(0, 4),
    );
    assert.deepEqual(
      r.map((p) => p.owner),
      x
        .turns(l)
        .slice(0, 4)
        .map((t) => t.clubId),
    );
    assert.deepEqual(r.map((p) => p.before).sort(), [1, 2, 3, 4]);
    assert.deepEqual(x.lotteryField(l), field, "the odds are the ones of before the draw");
    assert.deepEqual(x.lotteryResult(l), r);
    assert.equal(JSON.stringify(l), before, "looking changes nothing");
  });

test("a club that won twice in five years cannot win the lottery", async () => {
  const x = await load();
  const l = await until(x, small(x, { nhlRules: true }), (n) => n.phase === "Draft");
  const [worst] = x.lotteryField(l);
  const wins = (...years) => years.map((year) => ({ id: worst.clubId, year }));
  l.lotteryWins = wins(l.season - 1, l.season - 4);
  assert.equal(x.lotteryField(l)[0].share, 0);
  l.lotteryWins = wins(l.season - 1, l.season - 5);
  assert.ok(x.lotteryField(l)[0].share > 0);
  l.lotteryWins = wins(l.season - 1, l.season);
  assert.ok(x.lotteryField(l)[0].share > 0, "a win of this year does not count against itself");
});

test("Home follows the season", async () => {
  const x = await load();
  const l = small(x);
  const at = (phase, date) => x.stageNow({ ...l, phase, date: date ?? l.date });
  const { deadline } = x.seasonDates(l.season);
  assert.equal(at("Training camp"), "Camp");
  assert.equal(at("Regular season", x.addDays(deadline, -15)), "Season");
  assert.equal(at("Regular season", x.addDays(deadline, -14)), "Deadline");
  assert.equal(at("Regular season", deadline), "Deadline");
  assert.equal(at("Regular season", x.addDays(deadline, 1)), "Season");
  l.config.tradeDeadline = false;
  assert.equal(at("Regular season", deadline), "Season");
  assert.equal(at("Playoffs"), "Playoffs");
  const states = x.summer({ ...l, phase: "Draft" }).map((m) => m.state);
  assert.deepEqual(states, ["done", "now", "next", "later", "later"]);
});

test("the board shows a round pick by pick", async () => {
  const x = await load();
  const l = small(x);
  const picks = small(x);
  x.openDraft(picks);
  picks.user = x.turns(picks)[3].clubId;
  let n = picks;
  const states = () => x.roundBoard(n, 1).map((t) => t.state);
  assert.deepEqual(states().slice(0, 2), ["now", "later"]);
  assert.equal(x.nextTurn(n).wait, 3);
  for (let i = 1; i <= 3; i++) {
    n = x.nextPick(n);
    assert.equal(n.draft.made.length, i, "one pick at a time");
  }
  assert.deepEqual(states().slice(0, 5), ["made", "made", "made", "now", "later"]);
  assert.throws(() => x.nextPick(n), /on the clock/);
  // One at a time gives the same draft as all at once
  assert.deepEqual(n.draft.made, x.runDraft(picks).draft.made);
  assert.deepEqual(
    x
      .roundBoard(n, 1)
      .slice(0, 3)
      .map((t) => t.player.id),
    n.draft.made.map((m) => m.playerId),
  );
  assert.equal(x.roundBoard(l, 1).length, 0, "no board before the draft");
  assert.equal(x.nextTurn(x.runDraft(picks, true)), undefined);
});
