// The award races, the words that pop up after simulating, and where a player would stand at a club.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["alerts", "core", "create", "market", "season", "tradeRole"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    await import("../../scripts/quick.mjs"),
  );
const league = (x) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 5 });
const settle = (x, l) => (x.blocker(l) ? x.assistantRoster(l) : l);
/** Five weeks into the season */
const played = async (x) => {
  let l = settle(x, league(x));
  for (let i = 0; i < 60 && l.phase !== "Regular season"; i++)
    l = settle(x, (await x.advance(l, x.quickEngine, "day")).league);
  const start = l;
  for (let i = 0; i < 34; i++) l = settle(x, (await x.advance(l, x.quickEngine, "day")).league);
  return { start, l };
};
test("each award goes to the first player of its race", async () => {
  const x = await load();
  const { l } = await played(x);
  const races = x.awardRaces(l);
  assert.ok(races.length >= 5);
  for (const r of races) {
    const scores = r.list.map((e) => e.score);
    assert.deepEqual(
      scores,
      [...scores].sort((a, b) => b - a),
      r.name,
    );
    assert.equal(new Set(r.list.map((e) => e.playerId)).size, r.list.length, r.name);
  }
  assert.deepEqual(
    x.awardsNow(l).map((a) => [a.name, a.playerId]),
    races.filter((r) => r.list.length).map((r) => [r.name, r.list[0].playerId]),
  );
});
test("alerts say what changed, the urgent ones first, and never more than four", async () => {
  const x = await load();
  const { l } = await played(x);
  assert.deepEqual(x.alertsOf(l, l), []);
  const hurt = structuredClone(l);
  const mine = x.roster(hurt, hurt.user).filter((p) => !p.injury);
  for (const p of mine.slice(0, 6))
    p.injury = { description: "Bruised foot", until: x.addDays(l.date, 9) };
  const out = x.alertsOf(l, hurt);
  assert.equal(out.length, 4);
  assert.deepEqual(x.alertsOf(l, hurt), out);
  assert.ok(out.some((a) => a.id === "hurt-" + mine[0].id || a.tone === "decide"));
  const rank = { decide: 0, bad: 1, good: 2 };
  assert.deepEqual(
    out.map((a) => rank[a.tone]),
    out.map((a) => rank[a.tone]).sort(),
  );
});
test("a streak counts only the last results in a row", async () => {
  const x = await load();
  const l = structuredClone((await played(x)).l);
  const mine = l.schedule
    .filter((g) => g.result && !g.series && [g.home, g.away].includes(l.user))
    .sort((a, b) => a.date.localeCompare(b.date));
  const set = (g, won) => (g.result.score = (g.home === l.user) === won ? [3, 1] : [1, 3]);
  mine.forEach((g) => set(g, true));
  set(mine.at(-4), false);
  assert.equal(x.streak(l), 3);
  mine.slice(-2).forEach((g) => set(g, false));
  assert.equal(x.streak(l), -2);
});
test("a role follows the rank by overall among players of the same position", async () => {
  const x = await load();
  const l = league(x);
  const club = l.clubs.find((c) => c.id !== l.user).id;
  const centres = x
    .roster(l, club)
    .filter((p) => p.position === "C")
    .sort((a, b) => x.overall(b) - x.overall(a));
  assert.equal(x.roleAt(l, centres[0], club).text, "Line 1");
  assert.ok(x.roleAt(l, centres.at(-1), club).unit >= x.roleAt(l, centres[0], club).unit);
  const goalie = x
    .roster(l, club)
    .filter((p) => p.position === "G")
    .sort((a, b) => x.overall(b) - x.overall(a))[0];
  assert.equal(x.roleAt(l, goalie, club).text, "Starter");
});
