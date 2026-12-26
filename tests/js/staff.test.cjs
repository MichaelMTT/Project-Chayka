// J7: every staff role does something, an average one changes nothing, and the page says the same as the rules.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "season", "scouting", "staff", "condition"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;

/** Many players of one age at the user's club, whose staff all have the rating given */
function club(x, ratings, { age = 20, potential = 84, goalies = false } = {}) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  for (const s of l.staff) if (s.clubId === l.user) s.rating = ratings[s.role] ?? x.AVERAGE;
  const list = Object.values(l.players)
    .filter((p) => (p.position === "G") === goalies)
    .slice(0, 900);
  l.players = Object.fromEntries(list.map((p) => [p.id, p]));
  l.stats = {};
  for (const p of list) {
    for (const k of Object.keys(p.ratings))
      if ((k === "goaltending") === goalies) p.ratings[k] = 70;
    Object.assign(p, { clubId: l.user, status: "minors", potential, morale: 60 });
    p.birth = `${l.season - age}-07-01`;
  }
  return { l, list };
}
const years = (x, { l, list }, n, review = false) => {
  for (let y = 0; y < n; y++, l.season++) {
    for (const [date, share] of Object.entries(x.growthDays(l.season))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    if (review) x.reconsider(l);
  }
  return mean(list.map((p) => x.overall(p)));
};

test("a good head coach raises the ceilings of young skaters, a weak one lowers them", async () => {
  const x = await load();
  const ceiling = (rating) => {
    const set = club(x, { "Head coach": rating });
    set.l.date = `${set.l.season}-09-10`;
    for (let i = 0; i < 4; i++, set.l.season++) x.reconsider(set.l);
    return mean(set.list.map((p) => x.promise(p)));
  };
  const [weak, usual, good] = [45, 66, 90].map(ceiling);
  assert.ok(good - usual > 0.6 && good - usual < 2, `good: ${good - usual}`);
  assert.ok(usual - weak > 0.5 && usual - weak < 2, `weak: ${usual - weak}`);
});
test("a head coach is a reason at camp only for skaters who play for the club", async () => {
  const x = await load();
  const says = (l, p) =>
    x
      .outlooks(l)(p)
      .some((r) => r.text === "has a good head coach");
  const { l, list } = club(x, { "Head coach": 90 });
  assert.ok(says(l, list[0]));
  list[0].status = "rights";
  assert.ok(!says(l, list[0]));
  const net = club(x, { "Head coach": 90 }, { goalies: true });
  assert.ok(!says(net.l, net.list[0]));
});
test("a good trainer slows the decline of older players, and does nothing for the young", async () => {
  const x = await load();
  const after = (rating, age, potential) =>
    years(x, club(x, { Trainer: rating }, { age, potential }), 3);
  assert.ok(after(90, 34, 70) - after(45, 34, 70) > 0.3);
  assert.equal(after(90, 20, 84), after(45, 20, 84));
});
test("better coaches make players grow faster, each their own", async () => {
  const x = await load();
  const grown = (ratings, goalies) => years(x, club(x, ratings, { goalies }), 3);
  assert.ok(grown({ "Assistant coach": 90 }) > grown({ "Assistant coach": 45 }) + 0.2);
  assert.ok(grown({ "Goalie coach": 90 }, true) > grown({ "Goalie coach": 45 }, true) + 0.3);
  assert.equal(grown({ "Goalie coach": 90 }), grown({ "Goalie coach": 45 }));
});
test("the usual rating is what clubs really have", async () => {
  const x = await load();
  const all = [1, 2, 3].flatMap((seed) =>
    x.createLeague({ ...x.defaultConfig(), seed }).staff.filter((s) => s.clubId),
  );
  assert.ok(Math.abs(mean(all.map((s) => s.rating)) - x.AVERAGE) < 1);
});
test("the page names an effect for every role, in the right direction", async () => {
  const x = await load();
  for (const role of ["Head coach", "Assistant coach", "Goalie coach", "Scout", "Trainer"]) {
    assert.deepEqual(x.brings(role, x.AVERAGE), []);
    assert.ok(x.brings(role, 85).length, role);
    assert.notDeepEqual(x.brings(role, 85), x.brings(role, 50));
  }
  assert.match(x.brings("Goalie coach", 86)[0], /^−0\.20 goals against/);
  assert.match(x.brings("Trainer", 86).join(), /injuries 9% shorter,decline 8% slower/);
  assert.match(x.brings("Scout", 86, 45)[0], /faster/);
});
