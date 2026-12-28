// J10: players react to what the user does, and every complaint goes away when its cause does.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "market", "morale", "season", "storage", "subjects"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x) => x.createLeague({ ...x.defaultConfig(), seed: 12 });
/** Everyone's games from one date to another. The user's club loses unless `wins`. */
function play(x, l, to, dressed, wins = false) {
  for (const g of l.schedule) {
    if (g.date < l.date || g.date >= to || g.result) continue;
    const mine = [g.home, g.away].includes(l.user);
    const home = mine ? (g.home === l.user) === wins : true;
    g.result = { score: home ? [3, 2] : [2, 3], finish: "REG", shots: [30, 30], goals: [] };
    if (!mine) continue;
    for (const [id, minutes] of dressed) {
      const s = (l.stats[id] ??= { gp: 0, toi: 0, g: 0, a: 0, clubId: l.user });
      s.gp++;
      s.toi += minutes * 60;
    }
  }
  l.date = to;
}
const month = (x, l, to, dressed, wins) => {
  play(x, l, to, dressed, wins);
  x.settleMorale(l);
};
const says = (x, l, p, label) => x.moraleReasons(l, p).some((r) => r.label === label);
/** The user's best centres with minutes, the best first */
const centres = (x, l) =>
  x
    .roster(l, l.user)
    .filter((p) => p.position === "C")
    .sort((a, b) => x.overall(b) - x.overall(a));
const minutes = (list, skip) => list.filter((p) => p !== skip).map((p, i) => [p.id, 20 - i * 2]);

test("a benched player complains within a month and stops a month after coming back", async () => {
  const x = await load(),
    l = league(x);
  const list = centres(x, l),
    star = list[0];
  l.phase = "Regular season";
  month(x, l, "2026-11-01", minutes(list));
  assert.ok(!says(x, l, star, "Hardly plays"));
  month(x, l, "2026-12-01", minutes(list, star));
  assert.ok(says(x, l, star, "Hardly plays"), "sat out all of November");
  const low = star.morale;
  month(x, l, "2027-01-01", minutes(list, star));
  assert.ok(star.morale < low);
  month(x, l, "2027-02-01", minutes(list));
  assert.ok(l.stats[star.id].gp / l.stats[list[1].id].gp < 0.6, "still few games in the season");
  assert.ok(!says(x, l, star, "Hardly plays"), "played all of January");
});
test("moving up settles the wish for a bigger role, whatever the season's ice time", async () => {
  const x = await load(),
    l = league(x);
  const list = centres(x, l),
    star = list[0];
  assert.ok(list.length >= 4);
  l.phase = "Regular season";
  const low = list.map((p) => [p.id, p === star ? 6 : 15]);
  month(x, l, "2026-11-01", low);
  month(x, l, "2026-12-01", low);
  month(x, l, "2027-01-01", low);
  assert.ok(says(x, l, star, "Disagrees with the coach about ice time"));
  month(x, l, "2027-02-01", minutes(list));
  assert.ok(!says(x, l, star, "Disagrees with the coach about ice time"));
  assert.ok(says(x, l, star, "Has a big role"));
});
test("games missed through injury or before a trade are not held against the club", async () => {
  const x = await load(),
    l = league(x);
  const list = centres(x, l),
    star = list[0],
    second = list[1];
  l.phase = "Regular season";
  month(x, l, "2026-11-01", minutes(list));
  play(x, l, "2026-11-20", minutes(list, star));
  x.markRole(l, star, true);
  month(x, l, "2026-12-01", minutes(list));
  assert.ok(!says(x, l, star, "Hardly plays"));
  // The same absence without an injury does count.
  play(x, l, "2026-12-22", minutes(list, second));
  month(x, l, "2027-01-01", minutes(list));
  assert.ok(says(x, l, second, "Hardly plays"));
  x.newStart(second);
  assert.ok(!says(x, l, second, "Hardly plays"));
});
test("feeling underpaid shows when talks are open and ends with an extension", async () => {
  const x = await load(),
    l = league(x);
  const p = centres(x, l)[0];
  Object.assign(p.contract, { salary: l.config.minimum, years: 3, entry: false });
  assert.ok(!says(x, l, p, "Feels underpaid"), "nothing can be done yet");
  p.contract.years = 1;
  assert.ok(says(x, l, p, "Feels underpaid"));
  p.contract.next = { salary: 9e6, years: 4 };
  assert.ok(!says(x, l, p, "Feels underpaid"));
});
test("a veteran stops asking for a chance to win once the club is in a playoff place", async () => {
  const x = await load(),
    l = league(x);
  const p = centres(x, l)[0];
  p.birth = "1992-01-01";
  l.history = [1, 2].map((n) => ({
    year: l.season - n,
    champion: l.clubs[1].id,
    runnerUp: l.clubs[2].id,
    awards: [],
    standings: l.clubs
      .filter((c) => c.id !== l.user)
      .concat(l.clubs.find((c) => c.id === l.user))
      .map((c) => ({ clubId: c.id })),
  }));
  l.phase = "Regular season";
  assert.ok(says(x, l, p, "Wants a chance to win"));
  play(x, l, "2027-01-01", minutes(centres(x, l)), true);
  assert.ok(!says(x, l, p, "Wants a chance to win"));
  assert.ok(says(x, l, p, "The club is winning"));
});
test("every complaint says what helps", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Regular season";
  const list = centres(x, l),
    seen = new Set();
  const look = () => {
    for (const p of Object.values(l.players))
      if (p.clubId === l.user && ["club", "minors"].includes(p.status))
        for (const r of x.moraleReasons(l, p)) {
          if (r.by < 0) assert.ok(r.help, r.label);
          else assert.equal(r.help, undefined, r.label);
          if (r.by < 0) seen.add(r.label);
        }
  };
  l.staff.find((s) => s.clubId === l.user && s.role === "Head coach").rating = 40;
  l.talks[list[1].id] = { rounds: 0, until: "2027-08-01" };
  list[2].status = "minors";
  month(x, l, "2026-12-01", minutes(list, list[0]));
  look();
  assert.ok(seen.size >= 5, [...seen].join(", "));
});
test("the user hears once when a regular becomes unhappy, with the reason and what helps", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Regular season";
  const list = centres(x, l),
    star = list[0];
  star.morale = 46;
  const about = () => l.news.filter((n) => n.title === `${star.name} is unhappy`);
  month(x, l, "2026-12-01", minutes(list, star));
  assert.ok(star.morale < 45);
  assert.equal(about().length, 1);
  assert.equal(about()[0].body, "Hardly plays. Put the player in the lineup.");
  assert.equal(x.subjectOf(l, about()[0]).id, star.id);
  month(x, l, "2027-01-01", minutes(list, star));
  assert.equal(about().length, 1);
});
test("careers without marks play on, and marks survive saving", async () => {
  const x = await load(),
    l = league(x);
  l.phase = "Regular season";
  const list = centres(x, l);
  play(x, l, "2026-12-01", minutes(list, list[0]));
  assert.ok(Object.values(l.players).every((p) => !p.marks));
  const old = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.ok(says(x, old, old.players[list[0].id], "Hardly plays"));
  x.settleMorale(old);
  const again = x.checkLeague(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(again.players[list[0].id].marks, old.players[list[0].id].marks);
  assert.equal(again.players[list[0].id].marks.length, 2);
});
