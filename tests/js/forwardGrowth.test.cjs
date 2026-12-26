// J3: centres, wingers and kinds of forward grow differently, and nobody gets better by it.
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
const skills = ["skating", "shooting", "passing", "puck", "defence", "physical", "faceoffs"];
const strengths = {
  Skill: { passing: 9, puck: 9 },
  Power: { physical: 12 },
  Defensive: { defence: 12 },
  "All-round": {},
};
/** 200 forwards of 18 with one strength each, all with the same overall and potential */
function group(x, position, kind, focus = "Balanced") {
  const l = x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3 });
  const list = Object.values(l.players).slice(0, 200);
  l.players = Object.fromEntries(list.map((p) => [p.id, p]));
  l.stats = {};
  for (const p of list) {
    Object.assign(p, { position, focus, clubId: l.user, status: "minors", morale: 60 });
    p.birth = `${l.season - 18}-07-01`;
    for (const k of skills) p.ratings[k] = 62 + (strengths[kind][k] ?? 0);
    for (let gap; (gap = 63 - x.overall(p));) for (const k of skills) p.ratings[k] += gap;
    p.potential = 84;
  }
  assert.equal(x.forwardKind(list[0]), kind);
  return { l, list };
}
/** What a group gains on average, skill by skill */
function gain(x, { l, list }, years) {
  const was = list.map((p) => ({ o: x.overall(p), ...p.ratings }));
  for (let y = 0; y < years; y++, l.season++)
    for (const [date, share] of Object.entries(x.growthDays(l.season))) {
      l.date = date;
      x.develop(l, share * 12);
    }
  const by = (k) => mean(list.map((p, i) => (k === "o" ? x.overall(p) : p.ratings[k]) - was[i][k]));
  return Object.fromEntries(["o", ...skills].map((k) => [k, by(k)]));
}

test("skill, power and defensive forwards end up different, at the same overall", async () => {
  const x = await load();
  const g = Object.fromEntries(
    Object.keys(strengths).map((k) => [k, gain(x, group(x, "LW", k), 8)]),
  );
  // Each group starts far ahead at its own strength, so only the other two are compared.
  assert.ok(g.Power.shooting > g.Defensive.shooting + 1.5, "power forwards shoot more");
  assert.ok(g.Skill.shooting > g.Defensive.shooting + 1.5, "skilled forwards shoot more");
  assert.ok(g.Defensive.physical > g.Skill.physical + 2, "defensive forwards get stronger");
  assert.ok(g.Power.defence > g.Skill.defence + 1, "skilled forwards learn less defence");
  const all = Object.values(g).map((v) => v.o);
  assert.ok(Math.min(...all) > 10 && Math.max(...all) - Math.min(...all) < 1.5, `${all}`);
});

test("a strength keeps growing, but not without end", async () => {
  const x = await load();
  const p = group(x, "LW", "Power").list[0];
  const base = x.overall(p);
  const at = (ahead) => {
    p.ratings.physical = base + ahead;
    return x.shares(p, x.forwardKind(p), 22).physical;
  };
  assert.ok(at(5) > 1, `more than an even share: ${at(5)}`);
  assert.ok(at(14) < at(5) / 2, "far ahead it slows down");
});

test("centres learn to pass and take draws, wingers to shoot", async () => {
  const x = await load();
  const c = gain(x, group(x, "C", "All-round"), 8),
    w = gain(x, group(x, "RW", "All-round"), 8);
  assert.ok(c.passing > w.passing + 1 && c.faceoffs > w.faceoffs + 3);
  assert.ok(w.shooting > c.shooting + 1);
  assert.ok(Math.abs(c.o - w.o) < 1, `${c.o} and ${w.o}`);
});

test("legs come first and strength later", async () => {
  const x = await load();
  const p = group(x, "RW", "All-round").list[0];
  const young = x.shares(p, "All-round", 18),
    older = x.shares(p, "All-round", 26);
  assert.ok(young.skating > young.physical * 1.5);
  assert.ok(older.physical > older.skating * 1.2);
});

test("a focus changes the player, not the overall", async () => {
  const x = await load();
  const plain = gain(x, group(x, "RW", "All-round"), 5);
  for (const [focus, k] of [
    ["Skating", "skating"],
    ["Shooting", "shooting"],
    ["Playmaking", "passing"],
    ["Defence", "defence"],
    ["Strength", "physical"],
  ]) {
    const g = gain(x, group(x, "RW", "All-round", focus), 5);
    assert.ok(g[k] > plain[k] + 2.5, `${focus}: ${g[k]} against ${plain[k]}`);
    assert.ok(Math.abs(g.o - plain.o) < 0.6, `${focus}: overall ${g.o} against ${plain.o}`);
  }
});

test("a young forward learns more on a first line than on a fourth or in the stands", async () => {
  const x = await load();
  const year = (minutes) => {
    const set = group(x, "LW", "All-round");
    const line = Object.values(x.createLeague({ ...x.defaultConfig(), seed: 1 }).stats)[0];
    assert.equal(line, undefined);
    for (const [i, p] of set.list.entries()) {
      p.status = "club";
      // Somebody plays every night, so the others are measured against a full season.
      const gp = i && !minutes ? 5 : 80;
      set.l.stats[p.id] = { gp, g: 0, a: 0, toi: gp * (minutes || 15) * 60 };
    }
    set.l.season = 2026;
    return gain(x, set, 3).o;
  };
  const first = year(20),
    fourth = year(10),
    stands = year(0);
  assert.ok(first > fourth * 1.12, `${first} and ${fourth}`);
  assert.ok(fourth > stands * 1.03, `${fourth} and ${stands}`);
});

test("other clubs choose a focus for young forwards, and yours is left alone", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const young = Object.values(l.players).filter(
    (p) => p.clubId && ["C", "LW", "RW"].includes(p.position) && x.ageOf(l, p) < 26,
  );
  const was = new Map(Object.values(l.players).map((p) => [p.id, p.focus]));
  const theirs = young.filter((p) => p.clubId !== l.user),
    wanted = theirs.map((p) => x.clubFocus(p, x.forwardKind(p)));
  x.develop(l, 1);
  assert.ok(theirs.length > 100);
  assert.deepEqual(
    theirs.map((p) => p.focus),
    wanted,
  );
  assert.ok(new Set(theirs.map((p) => p.focus)).size >= 5, "they do not all choose the same");
  assert.ok(theirs.every((p) => p.focus !== "Goaltending"));
  for (const p of Object.values(l.players))
    if (p.clubId === l.user || p.position === "G") assert.equal(p.focus, was.get(p.id));
  // The choice stays for the season and is made again at camp.
  const [p] = theirs;
  p.focus = "Faceoffs";
  x.develop(l, 1);
  assert.equal(p.focus, "Faceoffs");
  const again = x.clubFocus(p, x.forwardKind(p));
  x.reconsider(l);
  assert.equal(p.focus, again);
});

test("power forwards decline sooner than defensive ones", async () => {
  const x = await load();
  const fade = (kind) => {
    const set = group(x, "LW", kind);
    for (const p of set.list) p.birth = `${set.l.season - 29}-07-01`;
    return gain(x, set, 4).o;
  };
  const power = fade("Power"),
    defensive = fade("Defensive");
  assert.ok(power < defensive - 0.4, `${power} and ${defensive}`);
});
