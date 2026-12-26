// J5: a goalie can be late, streaky or steady, and none of the three is worth more on average.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "season"].map((n) => import(f + n + ".mts")),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const spread = (a) => Math.sqrt(mean(a.map((v) => (v - mean(a)) ** 2)));

/** 900 goalies of one age and level, a third of them or so of each kind */
function goalies(x, { age = 18, rating = 62, potential = 84, status = "minors" } = {}) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 3 });
  const list = Object.values(l.players).slice(0, 900);
  l.players = Object.fromEntries(list.map((p) => [p.id, p]));
  l.stats = {};
  for (const p of list) {
    Object.assign(p, { position: "G", clubId: l.user, status, morale: 60, potential });
    p.birth = `${l.season - age}-07-01`;
    p.ratings.goaltending = rating;
  }
  return { l, list };
}
function play(x, { l, list }, years, review = false) {
  const rows = list.map((p) => ({ kind: x.goalieKind(p), at: [x.overall(p)] }));
  for (let y = 0; y < years; y++, l.season++) {
    for (const [date, share] of Object.entries(x.growthDays(l.season))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    if (review) x.reconsider(l);
    list.forEach((p, i) => rows[i].at.push(x.overall(p)));
  }
  return (kind, year) => rows.filter((r) => r.kind === kind).map((r) => r.at[year]);
}

test("a goalie keeps his kind, and all three are common", async () => {
  const x = await load();
  const { l, list } = goalies(x);
  const now = list.map(x.goalieKind);
  for (const k of ["Late", "Streaky", "Steady"]) {
    const share = now.filter((v) => v === k).length / now.length;
    assert.ok(share > 0.2 && share < 0.5, `${k}: ${share}`);
  }
  x.develop(l, 12);
  assert.deepEqual(list.map(x.goalieKind), now);
});

test("late goalies are far behind at 23 and still improve after 28", async () => {
  const x = await load();
  const at = play(x, goalies(x), 13);
  const gain = (k, from, to) => mean(at(k, to - 18)) - mean(at(k, from - 18));
  const behind = mean(at("Steady", 5)) - mean(at("Late", 5));
  assert.ok(behind > 1.5, `at 23: ${behind}`);
  assert.ok(gain("Late", 28, 31) > 1, `late after 28: ${gain("Late", 28, 31)}`);
  assert.ok(gain("Late", 28, 31) > gain("Steady", 28, 31) + 1);
  const end = mean(at("Late", 13)) - mean(at("Steady", 13));
  assert.ok(Math.abs(end) < 1.5, `level at 31: ${end}`);
});

test("streaky goalies change from year to year, and it averages out", async () => {
  const x = await load();
  const set = goalies(x, { age: 25, rating: 82, potential: 82 });
  // Only what a season does to a goalie, so without breakouts and stalls
  const at = play(x, set, 5, true);
  const change = (k) => {
    const all = [];
    for (let y = 1; y <= 5; y++) {
      const a = at(k, y - 1),
        b = at(k, y);
      a.forEach((v, i) => all.push(b[i] - v));
    }
    return all;
  };
  assert.ok(spread(change("Streaky")) > spread(change("Steady")) * 1.6);
  const drift = mean(at("Streaky", 5)) - mean(at("Steady", 5));
  // The rating curve bends, so up and down do not cancel to the last tenth.
  assert.ok(Math.abs(drift) < 1, `${drift}`);
});

test("a young goalie learns by playing", async () => {
  const x = await load();
  const year = (games) => {
    const set = goalies(x, { age: 20, rating: 74, status: "club" });
    set.list.forEach((p, i) => {
      // One goalie plays every night, so the season has a length.
      const gp = i ? games : 82;
      set.l.stats[p.id] = { gp, g: 0, a: 0, toi: gp * 3600, sa: gp * 28, ga: gp * 3 };
    });
    const level = () => mean(set.list.map((p) => p.ratings.goaltending));
    const before = level();
    play(x, set, 2);
    return level() - before;
  };
  const starter = year(55),
    backup = year(12);
  assert.ok(starter > backup * 1.12, `${starter} and ${backup}`);
});

test("a focus on goaltending gives nothing for free", async () => {
  const x = await load();
  const grow = (focus) => {
    const set = goalies(x);
    for (const p of set.list) p.focus = focus;
    play(x, set, 4);
    return mean(set.list.map((p) => x.overall(p)));
  };
  assert.equal(grow("Goaltending"), grow("Balanced"));
});
