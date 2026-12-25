const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["clubs", "core", "create", "lift", "market"].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x, seed = 4) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 16, playoffClubs: 8, seed });
/** Sets every rating, so the overall is exactly this */
const make = (p, rating) => {
  for (const k of Object.keys(p.ratings)) p.ratings[k] = rating;
  return p;
};

test("a player is worth more where the club is weak, and a second starter is worth little", async () => {
  const x = await load(),
    l = league(x);
  const [a, b, star] = Object.values(l.players)
    .filter((p) => p.position === "G")
    .slice(0, 3);
  make(star, 90);
  const weak = [make(a, 80), make(b, 78)];
  const need = x.gained(weak, star);
  const spare = x.gained([make(structuredClone(a), 92), b], star);
  assert.ok(need > spare * 2, `${need} against ${spare}`);
  assert.ok(spare > 0);
  // Adding someone below everyone who dresses changes nothing, and nobody makes a club worse.
  assert.equal(x.gained([make(a, 92), make(b, 91)], make(star, 70)), 0);
});

test("a contender wants more before it gives up its starting goalie", async () => {
  const x = await load(),
    l = league(x);
  const club = l.clubs.find((c) => c.id !== l.user);
  club.plan = "Contending";
  const goalie = x
    .roster(l, club.id)
    .filter((p) => p.position === "G")
    .sort((p, q) => x.quality(q) - x.quality(p))[0];
  delete goalie.contract.clause;
  const deal = {
    id: "t",
    date: l.date,
    clubs: [l.user, club.id],
    players: [[], [goalie.id]],
    picks: [[l.picks.find((k) => k.owner === l.user && k.round === 1).id], []],
  };
  const wise = x.judge(l, deal).need;
  x.ratingOnly.add(club.id);
  const plain = x.judge(l, deal).need;
  x.ratingOnly.clear();
  assert.ok(wise > plain + 0.5, `${wise} against ${plain}`);
});

test("a club that needs a goalie takes one before a better winger it has no use for", async () => {
  const x = await load(),
    l = league(x);
  const club = l.clubs.find((c) => c.id !== l.user);
  for (const p of Object.values(l.players)) if (p.status === "free") p.status = "retired";
  const own = x.roster(l, club.id);
  const goalies = own.filter((p) => p.position === "G"),
    wings = own.filter((p) => p.position.endsWith("W"));
  goalies.forEach((p) => make(p, 74));
  wings.forEach((p) => make(p, 86));
  // Room under the cap and on the roster
  for (const p of own) p.contract.salary = l.config.minimum;
  own
    .filter((p) => p.position.endsWith("D"))
    .slice(6)
    .forEach((p) => (p.status = "minors"));
  wings.slice(8).forEach((p) => (p.status = "minors"));
  const [goalie, wing] = ["G", "LW"].map((at) =>
    Object.values(l.players).find(
      (p) => p.position === at && p.clubId !== club.id && p.status === "club",
    ),
  );
  for (const [p, rating] of [
    [goalie, 86],
    [wing, 87],
  ]) {
    x.release(make(p, rating));
    delete p.home;
  }
  x.clubsShop(l, 1, club.id);
  assert.equal(goalie.clubId, club.id);
  assert.equal(wing.clubId, null);
});
