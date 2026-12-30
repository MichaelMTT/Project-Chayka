const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      [
        "core",
        "create",
        "goalies",
        "lines",
        "storage",
        "affiliate",
        "lineLocks",
        "lineupPresets",
      ].map((n) => import("../../src/renderer/sim/franchise/" + n + ".mts")),
    )),
  );

async function fixture() {
  const x = await load(),
    l = x.createLeague({ ...x.defaultConfig(), seed: 4 }),
    club = x.clubOf(l, l.user);
  const games = l.schedule.filter((g) => [g.home, g.away].includes(l.user));
  const i = games.findIndex((g, i) => i && x.addDays(games[i - 1].date, 1) === g.date);
  assert.ok(i >= 1);
  const last = games[i - 1],
    g = games[i],
    [first, second] = club.lines.goalies;
  const coach = l.staff.find((s) => s.clubId === club.id && s.role === "Goalie coach");
  const play = (id) => {
    last.result = {
      score: [2, 1],
      finish: "REG",
      shots: [22, 25],
      engine: "fixture",
      preview: false,
      stars: [],
      goals: [],
      byPeriod: [
        [1, 0, 1],
        [0, 1, 0],
      ],
      goalies:
        last.home === l.user
          ? [id, x.clubOf(l, last.away).lines.goalies[0]]
          : [x.clubOf(l, last.home).lines.goalies[0], id],
    };
  };
  l.date = g.date;
  play(first);
  const preview = () => x.goalieFor(l, l.user, g);
  const setup = () => x.setupFor(l, g).teams.find((t) => t.clubId === l.user).lines.goalies;
  return { x, l, club, coach, g, last, first, second, play, preview, setup };
}

test("goalie coach permission is explicit, reversible, repeatable and independent of assistant and match authority", async () => {
  const { x, l, club, coach, g, first, second, preview, setup } = await fixture();
  const original = x.setupFor(l, g);
  assert.equal(club.goalieRest, undefined);
  x.chooseWorkload(l, "own");
  assert.equal(preview().id, first);
  l.assistant = { off: true, keep: [first], called: [] };
  const manual = structuredClone(l);
  x.chooseWorkload(l, "rest");
  const saved = structuredClone(l);
  x.chooseWorkload(l, "rest");
  assert.equal(preview().id, second);
  assert.ok(preview().why.includes(coach.name));
  assert.match(preview().why, /goalie of record/);
  assert.deepEqual(setup(), [second, first]);
  assert.deepEqual(setup(), [second, first]);
  assert.deepEqual(l, saved);
  const next = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.deepEqual(x.goalieFor(next, l.user, g), preview());
  assert.equal(x.clubOf(x.viewOf(next), l.user).goalieRest, undefined);
  assert.throws(() => x.chooseWorkload(x.viewOf(next), "rest"));
  club.start = { game: g.id, id: first };
  assert.equal(preview().id, first);
  assert.deepEqual(setup(), [first, second]);
  assert.match(preview().why, /Your choice/);
  x.chooseWorkload(l, "own");
  assert.equal(club.start.id, first);
  delete club.start;
  assert.deepEqual(l, manual);
  x.chooseWorkload(l, "rest");
  x.chooseWorkload(l, "55");
  assert.equal(club.goalieRest, undefined);
  x.chooseWorkload(l, "auto");
  assert.deepEqual(x.setupFor(l, g), original);
  assert.throws(() => x.chooseWorkload(l, "typo"));
  assert.equal(club.workload, undefined);
  for (const malformed of [true, "yes", false]) {
    club.goalieRest = malformed;
    assert.throws(() => x.checkLeague(JSON.parse(JSON.stringify(l))), /permission/);
  }
});
test("rest depends on the actual previous result, an employed coach and the eligible tandem", async () => {
  const { x, l, club, coach, first, second, g, last, play, preview, setup } = await fixture();
  x.chooseWorkload(l, "rest");
  coach.clubId = null;
  assert.equal(preview().id, first);
  assert.match(preview().why, /No goalie coach/);
  coach.clubId = l.user;
  assert.equal(preview().id, second);
  assert.equal(x.startFor(l, club, { ...g, series: "round" }, club.lines.goalies).id, first);
  assert.equal(
    x.startFor(l, club, { ...g, date: x.addDays(g.date, 1) }, club.lines.goalies).id,
    first,
  );
  play(second);
  assert.equal(preview().id, first);
  delete last.result.goalies;
  assert.equal(preview().id, first);
  play(first);
  const extra = Object.values(l.players).find(
    (p) => p.position === "G" && p.status === "minors" && p.clubId === l.user,
  );
  extra.status = "club";
  const hurt = { description: "Knee", until: x.addDays(l.date, 4) };
  l.players[second].injury = hurt;
  assert.deepEqual(setup(), [first, extra.id]);
  assert.match(preview().why, /cover/);
  l.players[second].injury = null;
  l.players[first].injury = hurt;
  assert.deepEqual(setup(), [second, extra.id]);
  l.players[first].injury = null;
  assert.deepEqual(setup(), [second, first]);
  l.players[second].suspension = { games: 1 };
  assert.equal(preview().id, first);
  delete l.players[second].suspension;
  l.waivers.push({ playerId: second });
  assert.equal(preview().id, first);
});
test("the projected share follows the schedule and presets preserve manual slots and delegation", async () => {
  const { x, l, club, first, g } = await fixture();
  x.chooseWorkload(l, "rest");
  const spot = { unit: "forwards", row: 0, slot: 0 };
  const locked = x.setLineLock(l, spot, club.lines.forwards[0][0]);
  const applied = x.applyPreset(locked, x.previewPreset(locked, "Spread Out Lines"));
  const c = x.clubOf(applied, l.user);
  assert.equal(c.goalieRest, true);
  assert.deepEqual(c.lineLocks, x.clubOf(locked, l.user).lineLocks);
  assert.deepEqual(c.lines.goalies, club.lines.goalies);
  const sample = [0, 1, 2, 5, 7].map((days, i) => ({
    ...g,
    id: "fixture" + i,
    date: x.addDays(g.date, days),
  }));
  l.schedule = sample;
  assert.equal(x.starterShare(l, club, club.lines.goalies), 0.8);
  const starts = sample.map((game) => {
    const id = x.goalieFor(l, l.user, game).id;
    game.result = { goalies: game.home === l.user ? [id, "other"] : ["other", id] };
    return id;
  });
  assert.equal(starts.filter((id) => id === first).length, 4);
});
