// What the next game can change, what an injury costs, and the headline of a recap.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "absence",
        "core",
        "create",
        "market",
        "recap",
        "records",
        "season",
        "stakes",
        "verdict",
      ].map((n) => import(f + n + ".mts")),
    )),
    await import("../../scripts/quick.mjs"),
  );
const settle = (x, l) => (x.blocker(l) ? x.assistantRoster(l) : l);
const until = async (x, l, done, most = 200) => {
  for (let i = 0; i < most && !done(l); i++)
    l = settle(x, (await x.advance(settle(x, l), x.quickEngine, "day")).league);
  return l;
};
const fresh = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
/** The user's next game with a chosen result, and every other game up to that day won or lost by a rival */
const settleDay = (x, l, usWin, rival) => {
  const n = structuredClone(l),
    g = x.nextUserGame(n);
  const put = (game, homeWins) =>
    (game.result = { score: homeWins ? [3, 1] : [1, 3], finish: "REG" });
  for (const game of n.schedule)
    if (!game.result && game.date <= g.date && game.id !== g.id) put(game, game.away !== rival);
  put(
    n.schedule.find((y) => y.id === g.id),
    (g.home === n.user) === usWin,
  );
  return n;
};
test("a stake that promises a place keeps it, whatever the others do", async () => {
  const x = await load();
  let l = fresh(x),
    promised = 0,
    warned = 0;
  for (let day = 0; day < 190 && l.phase !== "Playoffs"; day++) {
    l = settle(x, (await x.advance(settle(x, l), x.quickEngine, "day")).league);
    if (l.phase !== "Regular season" || !x.nextUserGame(l)) continue;
    const copy = JSON.stringify(l),
      list = x.stakesOf(l);
    assert.equal(JSON.stringify(l), copy, "reading stakes changes nothing");
    assert.ok(list.length <= 3);
    assert.equal(new Set(list.map((s) => s.id)).size, list.length);
    const name = x.clubOf(l, l.user).conference;
    const pass = list.find((s) => s.id === "pass"),
      into = list.find((s) => s.id === "in");
    for (const c of l.clubs.filter((c) => c.conference === name && c.id !== l.user)) {
      const after = x.conferenceOf(settleDay(x, l, true, c.id), name).map((r) => r.clubId);
      if (pass?.text === `Win and you pass ${x.theClub(l, c.id)}.`) {
        promised++;
        assert.ok(after.indexOf(l.user) < after.indexOf(c.id), pass.text);
      }
      if (into) assert.ok(after.indexOf(l.user) < l.config.playoffClubs / 2, into.text);
    }
    warned += list.some((s) => s.id === "caught" || s.id === "out");
  }
  assert.ok(promised > 0 && warned > 0);
});
test("a series says who can end it", async () => {
  const x = await load();
  const l = await until(x, fresh(x), (l) => l.phase === "Playoffs" && l.series.length, 260);
  const s = l.series[0];
  const at = (wins, user) => {
    const n = structuredClone(l);
    n.user = user;
    n.series[0].wins = wins;
    delete n.series[0].winner;
    if (!n.schedule.some((g) => g.series === s.id && !g.result))
      delete n.schedule.find((g) => g.series === s.id).result;
    return x.stakesOf(n).map((y) => y.text);
  };
  const last = Math.floor(l.config.bestOf / 2);
  assert.ok(at([last, 0], s.clubs[0]).includes("Win and you go through."));
  assert.ok(at([last, 0], s.clubs[1]).includes("Lose and your season is over."));
  assert.equal(at([last, last], s.clubs[0]).length >= 2, true);
});
test("an injury shows the open spot, the games and healthy help, only for the user's club", async () => {
  const x = await load();
  const l = structuredClone(await until(x, fresh(x), (l) => l.phase === "Regular season"));
  const star = x
    .roster(l, l.user)
    .filter((p) => x.available(l, p) && p.position !== "G")
    .sort((a, b) => x.overall(b) - x.overall(a))[0];
  assert.equal(x.absence(l, star), null);
  star.injury = { description: "Upper body", until: x.addDays(l.date, 30) };
  const a = x.absence(l, star);
  assert.match(a.place, /^(line|pair) \d$/);
  assert.ok(a.games[0] <= a.games[1]);
  assert.notEqual(a.into?.id, star.id);
  for (const p of a.calls) {
    assert.equal(p.status, "minors");
    assert.equal(p.clubId, l.user);
    assert.equal(x.group(p.position), x.group(star.position));
  }
  assert.equal(x.absence({ ...l, user: l.clubs.find((c) => c.id !== l.user).id }, star), null);
});
test("the headline follows the results", async () => {
  const x = await load();
  const l = await until(x, fresh(x), (l) => l.phase === "Regular season");
  const mine = l.schedule.filter((g) => [g.home, g.away].includes(l.user)).slice(0, 4);
  const run = (wins) => {
    const games = mine.map((g, i) => ({
      ...g,
      result: { score: i < wins === (g.home === l.user) ? [4, 2] : [2, 4], finish: "REG" },
    }));
    return x.verdictOf(l, {
      games,
      regular: { pts: wins * 2 },
      best: [],
      worst: [],
    });
  };
  assert.deepEqual(
    [4, 3, 2, 1, 0].map((n) => run(n).tone),
    ["great", "good", "even", "bad", "awful"],
  );
  assert.equal(run(4).title, "Perfect: four for four");
  assert.equal(run(0).title, "No wins in four");
  assert.equal(x.verdictOf(l, { games: mine.slice(0, 1) }), null);
});
test("winning or losing a series is the headline of the recap", async () => {
  const x = await load();
  const l = structuredClone(
    await until(x, fresh(x), (l) => l.series.some((s) => s.winner && s.round === 1), 260),
  );
  const s = l.series.find((s) => s.winner && s.round === 1),
    games = l.schedule.filter((g) => g.series === s.id && g.result);
  const told = (user) =>
    x.verdictOf({ ...l, user }, { games, playoffs: [0, 0], best: [], worst: [] });
  const loser = s.clubs.find((c) => c !== s.winner);
  // With four clubs in the playoffs, the first round is the conference final.
  const { conference } = x.clubOf(l, s.winner);
  assert.equal(told(s.winner).title, `You are ${conference} Conference champions`);
  assert.equal(told(s.winner).trophy.kind, conference === "Western" ? "west" : "east");
  assert.equal(told(loser).trophy, undefined);
  assert.ok(told(s.winner).text.startsWith(`You beat ${x.theClub(l, loser)}.`));
  assert.equal(told(s.winner).tone, "great");
  assert.equal(told(loser).series, [...s.wins].sort().join("–"));
  assert.equal(told(loser).title, "Your season is over");
  assert.match(told(s.winner).text, /On to the final\.$/);
});
