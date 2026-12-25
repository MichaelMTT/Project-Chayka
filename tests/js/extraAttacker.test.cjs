const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["engine/contract", "engine/registry", "franchise/core", "franchise/create"]
        .concat(["franchise/lines", "franchise/storage"])
        .map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 4) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
/** Share of the time with an empty net that each player is out */
async function out(x, setup, from = 2400, to = 2500) {
  const s = await x
    .engine()
    .open(setup, [{ at: from, side: "home", command: { type: "empty-net", pulled: true } }]);
  await s.advance(from + 1);
  const n = {},
    { frames } = await s.advance(to);
  for (const fr of frames) for (const id of fr.onIce) n[id] = (n[id] ?? 0) + 1 / frames.length;
  s.close();
  return n;
}

test("the chosen six play when the goalie is pulled", async () => {
  const x = await load(),
    l = league(x);
  let named = 0,
    none = 0;
  for (const g of l.schedule.slice(0, 12)) {
    const setup = x.setupFor(l, g),
      { lines } = setup.teams[0];
    // The last forwards and defenders, who would not be chosen by themselves
    lines.extra = [...lines.forwards[3], lines.defence[2][0], ...lines.forwards[2].slice(0, 2)];
    const unit = [...lines.extra];
    const sum = (n) => unit.reduce((a, id) => a + (n[id] ?? 0), 0) / 6;
    named += sum(await out(x, setup)) / 12;
    delete lines.extra;
    none += sum(await out(x, setup)) / 12;
  }
  assert.ok(named > none + 0.2, `${named} against ${none}`);
});

test("a game without the unit still plays, and a wrong one is refused", async () => {
  const x = await load(),
    l = league(x),
    setup = x.setupFor(l, l.schedule[0]);
  const { lines } = setup.teams[0];
  assert.equal(new Set(lines.extra).size, 6);
  const known = new Map(setup.teams[0].players.map((p) => [p.id, p]));
  assert.deepEqual(x.checkLines(lines, known), []);
  const wrong = (extra) => x.checkLines({ ...lines, extra }, known).join(" ");
  assert.match(wrong(lines.extra.slice(1)), /six different/);
  assert.match(wrong([...lines.extra.slice(1), lines.extra[1]]), /six different/);
  assert.match(wrong([...lines.extra.slice(1), lines.goalies[0]]), /goalie is in a skater spot/);
  delete lines.extra;
  assert.ok((await x.engine().result(setup)).finish);
});

test("lines from an older career get a unit, and a hurt player in it is replaced", async () => {
  const x = await load(),
    l = league(x),
    club = l.clubs.find((c) => c.id === l.user);
  club.lines = x.autoLines(x.roster(l, club.id));
  const [first] = club.lines.extra;
  delete club.lines.extra;
  const { lines, changed } = x.repairLines(l, club);
  assert.equal(lines.extra.length, 6);
  assert.deepEqual(changed, []);
  assert.equal(club.lines.extra, undefined, "looking changes nothing");
  club.lines = structuredClone(lines);
  l.players[first].injury = { description: "Knee", until: x.addDays(l.date, 30) };
  const fixed = x.repairLines(l, club).lines;
  assert.ok(!fixed.extra.includes(first));
  assert.equal(new Set(fixed.extra).size, 6);
  const dressed = [...fixed.forwards.flat(), ...fixed.defence.flat()];
  assert.ok(fixed.extra.every((id) => dressed.includes(id)));
  assert.match(
    x.lineProblems(l, club.id, { ...fixed, extra: [first, ...fixed.extra.slice(1)] }).join(" "),
    /Goalie pulled/,
  );
});
