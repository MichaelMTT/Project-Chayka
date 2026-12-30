// What the final horn says about a game, and the trophies of the last two rounds.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "horn", "records", "preview", "season", "stakes", "trophies"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    await import("../../scripts/quick.mjs"),
  );
const fresh = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const goal = (side, i) => ({ id: i, type: "goal", side, player: side + i, period: 1, clock: 60 });
const played = (sides, score, finish = "REG") => ({ events: sides.map(goal), score, finish });

test("the horn counts the game before it is recorded, and changes nothing", async () => {
  const x = await load(),
    l = fresh(x),
    g = x.nextUserGame(l),
    home = g.home === l.user;
  const score = (won) => (won === home ? [3, 1] : [1, 3]);
  const copy = JSON.stringify(l);
  const win = x.hornOf(l, g, { score: score(true), finish: "REG" });
  assert.deepEqual([win.tone, win.title], ["win", "You win"]);
  assert.match(win.text, /^You are 1-0-0, with 2 points\.$/);
  const loss = x.hornOf(l, g, { score: score(false), finish: "OT" });
  assert.deepEqual([loss.tone, loss.title], ["loss", "You lose in overtime"]);
  assert.match(loss.text, /^You are 0-0-1, with 1 point\.$/);
  const other = l.schedule.find((y) => ![y.home, y.away].includes(l.user));
  assert.equal(x.hornOf(l, other, { score: [2, 0], finish: "REG" }).tone, "even");
  assert.equal(JSON.stringify(l), copy);
});
test("a series that ends says so, with its trophy only for the winner", async () => {
  const x = await load(),
    l = fresh(x),
    foe = (same) =>
      l.clubs.find(
        (c) => c.id !== l.user && (c.conference === x.clubOf(l, l.user).conference) === same,
      ).id;
  l.phase = "Playoffs";
  const say = (round, wins, won, level) => {
    const rival = foe(round === 1);
    l.level = level;
    l.series = [{ id: "s", round, clubs: [l.user, rival], wins }];
    const g = { id: "x", series: "s", home: l.user, away: rival, date: l.date };
    return x.hornOf(l, g, { score: won ? [2, 1] : [1, 2], finish: "REG" });
  };
  const last = Math.floor(l.config.bestOf / 2);
  assert.equal(say(1, [0, 1], true).text, "The series is tied 1–1.");
  assert.equal(say(1, [1, 1], true).text, "You lead the series 2–1.");
  assert.equal(say(1, [1, 1], false).text, "You trail the series 1–2.");
  assert.equal(say(1, [1, 1], true).trophy, undefined);
  const side = say(1, [last, 0], true);
  assert.match(side.title, /^You are \w+ Conference champions$/);
  assert.ok(["east", "west"].includes(side.trophy.kind));
  assert.match(side.text, /On to the final\.$/);
  const cup = say(2, [last, 0], true);
  assert.deepEqual([cup.title, cup.trophy.kind], ["You are champions", "cup"]);
  assert.equal(say(2, [last, 0], true, "AHL").trophy.kind, "bowl");
  const out = say(2, [0, last], false);
  assert.deepEqual([out.title, out.trophy], ["Your season is over", undefined]);
});
test("earlier rounds have no trophy", async () => {
  const x = await load(),
    l = fresh(x);
  l.config.playoffClubs = 16;
  const pair = l.clubs.filter((c) => c.conference === l.clubs[0].conference).map((c) => c.id);
  assert.equal(x.trophyOf(l, { clubs: pair.slice(0, 2), round: 2 }, pair[0]), null);
  assert.ok(x.trophyOf(l, { clubs: pair.slice(0, 2), round: 3 }, pair[0]));
});
test("the story of a game fits the side that hears it", async () => {
  const { storyOf, winnerOf } = await load(),
    names = ["the Bruins", "the Capitals"];
  const back = played(["away", "away", "home", "home", "home"], [3, 2]);
  assert.equal(storyOf(back, names, "home"), "You came back from 2–0 down.");
  assert.equal(storyOf(back, names, "away"), "You had a 2–0 lead.");
  assert.equal(storyOf(back, names, null), "The Bruins came back from 2–0 down.");
  assert.deepEqual(winnerOf(back).score, [3, 2]);
  assert.equal(storyOf(played(["home"], [1, 0]), names, "away"), "You were shut out.");
  const rout = played(["home", "home", "away", "home", "home"], [4, 1]);
  assert.equal(storyOf(rout, names, "home"), "You never trailed.");
  assert.deepEqual(winnerOf(rout).score, [2, 0]);
  assert.equal(storyOf(played(["home", "away", "home"], [2, 1]), names, "home"), "");
  const so = {
    score: [1, 0],
    finish: "SO",
    events: [{ id: 1, type: "shootout", outcome: "goal", side: "home", player: "a" }],
  };
  assert.equal(storyOf(so, names, "home"), "");
  assert.equal(winnerOf(so).score, null);
});
