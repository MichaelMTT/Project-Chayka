// J30: former players become coaches and scouts without changing how good the staff of the league are.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "staffMarket", "secondCareers", "storage", "subjects"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
/** A league at camp in which some players stopped after last season */
function camp(x, count = 12, seed = 3) {
  const l = x.createLeague({ ...x.defaultConfig(), seed });
  l.season++;
  const list = Object.values(l.players).filter((p) => p.status === "club");
  const gone = [...list.filter((p) => p.position === "G").slice(0, 3), ...list.slice(0, count)];
  for (const p of new Set(gone)) stop(l, p, 10);
  return l;
}
function stop(l, p, seasons, last = l.season - 1) {
  Object.assign(p, { status: "retired", clubId: null, contract: null, career: [] });
  const first = last - seasons + 1;
  p.totals = {
    regular: { gp: 700, g: 100, a: 201, w: 300, seasons, first, last, clubs: [l.user] },
  };
}
const plain = (l) => l.staff.map(({ name: _, playerId: __, ...s }) => s);

test("former players take the place of new people and change neither ratings nor pay", async () => {
  const x = await load(),
    a = camp(x),
    b = structuredClone(a);
  for (const p of Object.values(b.players)) delete p.totals;
  x.staffCamp(a, x.makeStaff);
  x.staffCamp(b, x.makeStaff);
  const started = a.staff.filter((s) => s.playerId);
  assert.ok(started.length > 0 && started.length <= x.STARTS, `${started.length} started`);
  assert.equal(b.staff.filter((s) => s.playerId).length, 0);
  assert.deepEqual(plain(a), plain(b));
  assert.equal(a.rng, b.rng);
  const news = a.news.find((n) => n.title === "Former players look for staff jobs");
  assert.ok(started.every((s) => news.body.includes(s.name)));
  assert.deepEqual(x.subjectOf(a, news), { kind: "page", page: "Front office", tab: "Staff" });
});
test("goalies coach goalies, skaters skaters, and nobody starts as a head coach or trainer", async () => {
  const x = await load(),
    kinds = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const l = camp(x, 12, seed);
    l.staff = l.staff.filter((s) => s.clubId);
    x.staffCamp(l, x.makeStaff);
    for (const s of l.staff.filter((c) => c.playerId)) {
      const p = x.playerOf(l, s);
      assert.equal(s.name, p.name);
      assert.equal(s.clubId, null);
      assert.equal(x.staffJob(l, p), s);
      const goalie = p.position === "G";
      assert.ok(["Scout", goalie ? "Goalie coach" : "Assistant coach"].includes(s.role), s.role);
      kinds.add(goalie + s.role);
    }
  }
  assert.ok(kinds.size >= 3, [...kinds].join());
});
test("short careers, players who stopped earlier and those with a post are left out", async () => {
  const x = await load(),
    l = camp(x, 0),
    list = Object.values(l.players).filter((p) => p.status === "club" && p.position !== "G");
  const young = `${l.season - 25}-01-01`,
    old = `${l.season - 36}-01-01`;
  for (const p of Object.values(l.players))
    if (p.status === "retired") {
      stop(l, p, 3);
      p.birth = young;
    }
  stop(l, list[0], 9, l.season - 2);
  assert.deepEqual(x.justStopped(l), []);
  stop(l, list[2], 1);
  list[2].birth = old;
  assert.deepEqual(x.justStopped(l), [list[2]]);
  list[2].birth = young;
  stop(l, list[1], x.PLAYED);
  list[1].birth = young;
  assert.deepEqual(
    x.justStopped(l).map((p) => p.id),
    [list[1].id],
  );
  l.staff[0].playerId = list[1].id;
  assert.deepEqual(x.justStopped(l), []);
});
test("the playing career is told in a few words", async () => {
  const x = await load(),
    l = camp(x),
    of = (goalie) =>
      Object.values(l.players).find(
        (p) => p.status === "retired" && (p.position === "G") === goalie,
      );
  assert.equal(x.playedText(of(false)), "On record as a player: 10 seasons, 700 games, 301 points");
  assert.equal(x.playedText(of(true)), "On record as a player: 10 seasons, 700 games, 300 wins");
  const p = of(true);
  Object.assign(p.totals.regular, { seasons: 1, gp: 1, w: 1 });
  assert.equal(x.playedText(p), "On record as a player: 1 season, 1 game, 1 win");
});
test("careers without former players open, and damaged ones are refused", async () => {
  const x = await load(),
    l = camp(x);
  x.checkLeague(structuredClone(l));
  x.staffCamp(l, x.makeStaff);
  assert.ok(l.staff.some((s) => s.playerId));
  x.checkLeague(structuredClone(l));
  const active = Object.values(l.players).find((p) => p.status === "club").id;
  for (const playerId of ["nobody", 7, null, active]) {
    const bad = structuredClone(l);
    bad.staff[0].playerId = playerId;
    assert.throws(() => x.checkLeague(bad), /former player/, String(playerId));
  }
  const twice = structuredClone(l);
  twice.staff[0].playerId = twice.staff.find((s) => s.playerId).playerId;
  assert.throws(() => x.checkLeague(twice), /former player/);
});
