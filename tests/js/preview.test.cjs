// The numbers on player cards and game previews.
const test = require("node:test");
const assert = require("node:assert/strict");
const load = () =>
  Promise.all(
    ["create", "preview", "subjects", "core", "records"].map(
      (f) => import(`../../src/renderer/sim/franchise/${f}.mts`),
    ),
  );
const line = (l, id, playoffs, more) => {
  const p = l.players[id];
  return {
    season: l.season,
    playoffs,
    clubId: p.clubId,
    gp: 10,
    g: 0,
    a: 0,
    sa: 0,
    ga: 0,
    ...more,
  };
};

test("cards and previews", async (t) => {
  const [create, v, subjects, core, records] = await load();
  const l = create.createLeague({ ...create.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3 });
  const g = l.schedule.find((x) => !x.result);
  const of = (club, test) => core.roster(l, club).filter(test);

  await t.test(
    "before a game is played the best rated players are compared, away club first",
    () => {
      const d = v.duels(l, g.away, g.home);
      assert.deepEqual(
        d.map((x) => x.label),
        ["Best forward", "Best defenseman", "Best goalie"],
      );
      for (const x of d) {
        assert.equal(x.sides[0].p.clubId, g.away);
        assert.equal(x.sides[1].p.clubId, g.home);
        assert.equal(x.sides[0].value, core.overall(x.sides[0].p));
      }
    },
  );
  await t.test("later the leaders are, without anyone who cannot play", () => {
    const [a, b] = of(g.away, (p) => p.position === "C"),
      [c] = of(g.home, (p) => p.position === "C");
    const [ga] = of(g.away, (p) => p.position === "G"),
      [gh, backup] = of(g.home, (p) => p.position === "G");
    l.stats = {
      [a.id]: line(l, a.id, false, { g: 9, a: 9 }),
      [b.id]: line(l, b.id, false, { g: 5, a: 1 }),
      [c.id]: line(l, c.id, false, { g: 3, a: 4 }),
      [ga.id]: line(l, ga.id, false, { sa: 300, ga: 30 }),
      [gh.id]: line(l, gh.id, false, { sa: 300, ga: 27 }),
      ...(backup && { [backup.id]: line(l, backup.id, false, { gp: 1, sa: 20, ga: 0 }) }),
    };
    const find = (label) => v.duels(l, g.away, g.home).find((x) => x.label === label);
    assert.equal(find("Points").sides[0].p.id, a.id);
    assert.equal(find("Points").sides[0].value, 18);
    // The backup's perfect night does not make them the goalie to watch.
    assert.equal(find("Save percentage").sides[1].p.id, gh.id);
    a.injury = { description: "Knee", until: core.addDays(l.date, 20) };
    assert.equal(find("Points").sides[0].p.id, b.id);
    a.injury = null;
    assert.equal(v.placeOf(l, a), 1);
    assert.equal(v.placeOf(l, c), 2);
    assert.equal(v.placeOf(l, b), 3);
    assert.equal(v.placeOf(l, gh), 1);
    if (backup) assert.equal(v.placeOf(l, backup), null);
    assert.equal(v.seasonOf(l, a).s.g, 9);
  });
  await t.test("a player without games has no season line", () => {
    const p = Object.values(l.players).find((x) => x.status === "club" && !l.stats[x.id]);
    assert.equal(v.seasonOf(l, p), null);
    assert.equal(v.placeOf(l, p), null);
  });
  await t.test("the likely goalie is one who can play, and records start empty", () => {
    const p = v.likelyGoalie(l, g.home, g);
    assert.equal(p.position, "G");
    assert.equal(p.clubId, g.home);
    assert.equal(v.recordNow(l, g.home, false).gp, 0);
    assert.deepEqual(v.meetings(l, g), []);
    assert.equal(records.standings(l).length, l.clubs.length);
  });
  await t.test("a message finds the clubs it names, in the order of the text", () => {
    const [a, b, c] = l.clubs;
    const found = subjects.namedClubs(l, {
      title: `${core.clubName(b)} make an offer`,
      body: `They want a player of ${core.clubName(a)}.`,
    });
    assert.deepEqual(
      found.map((x) => x.id),
      [b.id, a.id],
    );
    assert.ok(!found.includes(c));
  });
});
test("nothing in the game asks with a popup", () => {
  const fs = require("node:fs"),
    path = require("node:path");
  const root = path.resolve(__dirname, "../../src/renderer/sim");
  for (const f of fs.readdirSync(root, { recursive: true }))
    if (/\.(tsx?|mts)$/.test(f) && !f.includes("frozen"))
      assert.doesNotMatch(
        fs.readFileSync(path.join(root, f), "utf8"),
        /(?<![\w.])(confirm|alert|prompt)\(/,
        f,
      );
});
