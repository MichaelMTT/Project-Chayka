// J4: offensive and defensive defenders grow differently, a little later than forwards, and nobody
// gets better by it.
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
const lean = {
  Offensive: { passing: 8, puck: 8, shooting: 8 },
  Defensive: { defence: 8, physical: 8 },
  "Two-way": {},
};
/** 150 players of one kind with the same overall and potential, in a league with its own defenders */
function group(x, kind, { age = 18, position = "LD", focus = "Balanced", status = "minors" } = {}) {
  const l = x.createLeague({ ...x.defaultConfig(), seed: 3 });
  const list = Object.values(l.players)
    .filter((p) => p.status !== "club")
    .slice(0, 150);
  const keep = Object.values(l.players).filter((p) => p.status === "club");
  l.players = Object.fromEntries([...keep, ...list].map((p) => [p.id, p]));
  l.stats = {};
  // What is normal for a defender in this league
  const usual = keep.filter((p) => x.group(p.position) === "D");
  for (const p of list) {
    Object.assign(p, { position, focus, clubId: l.user, status, morale: 60 });
    p.birth = `${l.season - age}-07-01`;
    for (const k of skills)
      p.ratings[k] =
        62 + Math.round(mean(usual.map((q) => q.ratings[k] - x.overall(q)))) + (lean[kind][k] ?? 0);
    for (let gap; (gap = 63 - x.overall(p));) for (const k of skills) p.ratings[k] += gap;
    p.potential = 84;
  }
  if (position === "LD") assert.equal(x.kinds(l)(list[0]), kind);
  return { l, list };
}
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

test("offensive and defensive defenders grow in their own way, at the same overall", async () => {
  const x = await load();
  const [o, d, t] = ["Offensive", "Defensive", "Two-way"].map((k) => gain(x, group(x, k), 10));
  assert.ok(o.puck > d.puck + 1 && o.passing > d.passing + 0.5, "the puck");
  assert.ok(d.defence > o.defence + 0.5 && d.physical > o.physical + 1, "their own end");
  const all = [o.o, d.o, t.o];
  assert.ok(Math.min(...all) > 11 && Math.max(...all) - Math.min(...all) < 1.2, `${all}`);
});

test("defenders take longer than forwards and catch up", async () => {
  const x = await load();
  const at = (kind, position, years) => gain(x, group(x, kind, { position }), years).o;
  const early = at("Two-way", "RW", 4) - at("Two-way", "LD", 4),
    late = at("Two-way", "RW", 10) - at("Two-way", "LD", 10);
  assert.ok(early > 0.3, `behind at 22: ${early}`);
  assert.ok(Math.abs(late) < 0.6, `level at 28: ${late}`);
});

test("defensive defenders last longer than offensive ones", async () => {
  const x = await load();
  const fade = (kind) => gain(x, group(x, kind, { age: 29 }), 4).o;
  const o = fade("Offensive"),
    d = fade("Defensive");
  assert.ok(d > o + 0.25, `${d} and ${o}`);
});

test("a focus changes a defender, not the overall", async () => {
  const x = await load();
  const plain = gain(x, group(x, "Two-way"), 5);
  for (const [focus, k] of [
    ["Skating", "skating"],
    ["Shooting", "shooting"],
    ["Playmaking", "passing"],
    ["Defence", "defence"],
    ["Strength", "physical"],
  ]) {
    const g = gain(x, group(x, "Two-way", { focus }), 5);
    assert.ok(g[k] > plain[k] + 2.5, `${focus}: ${g[k]} against ${plain[k]}`);
    assert.ok(Math.abs(g.o - plain.o) < 0.6, `${focus}: overall ${g.o} against ${plain.o}`);
  }
});

test("a young defender learns more on a first pair than on a third", async () => {
  const x = await load();
  const year = (minutes) => {
    const set = group(x, "Two-way", { status: "club" });
    for (const p of set.list) set.l.stats[p.id] = { gp: 80, g: 0, a: 0, toi: 80 * minutes * 60 };
    return gain(x, set, 3).o;
  };
  const first = year(23.5),
    third = year(15.5);
  assert.ok(first > third * 1.08, `${first} and ${third}`);
});

test("kinds do not depend on how a lineup spreads its skills", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const own = Object.values(l.players).filter(
    (p) => p.status === "club" && x.group(p.position) === "D",
  );
  const now = () => own.map(x.kinds(l));
  const before = now();
  for (const k of ["Offensive", "Defensive", "Two-way"]) {
    const share = before.filter((v) => v === k).length / own.length;
    assert.ok(share > 0.15 && share < 0.6, `${k}: ${share}`);
  }
  // Supplied lineups rate the shot of a defender about as high as the rest.
  for (const p of own) p.ratings.shooting += 9;
  assert.deepEqual(now(), before);
});

test("other clubs choose a focus for young defenders, and yours is left alone", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), seed: 5 });
  const young = Object.values(l.players).filter(
    (p) => p.clubId && x.group(p.position) === "D" && x.ageOf(l, p) < 26,
  );
  x.develop(l, 1);
  const theirs = young.filter((p) => p.clubId !== l.user);
  assert.ok(theirs.length > 60 && theirs.every((p) => p.focus !== "Balanced"));
  assert.ok(new Set(theirs.map((p) => p.focus)).size >= 5, "they do not all choose the same");
  assert.ok(theirs.every((p) => !["Goaltending", "Faceoffs"].includes(p.focus)));
  assert.ok(young.filter((p) => p.clubId === l.user).every((p) => p.focus === "Balanced"));
});

test("kinds stay believable: the gap does not run away over a career", async () => {
  const x = await load();
  const l = x.createLeague({ ...x.defaultConfig(), seed: 2 });
  const other = l.clubs.find((c) => c.id !== l.user).id;
  x.makeClass(l, l.season);
  x.makeClass(l, l.season);
  const own = Object.values(l.players).filter((p) => p.status === "pool" && p.position !== "G");
  for (const p of own) Object.assign(p, { status: "minors", clubId: other });
  const side = (p) =>
    (p.ratings.passing + p.ratings.puck) / 2 - (p.ratings.defence + p.ratings.physical) / 2;
  const width = (defence) => {
    const v = own.filter((p) => (x.group(p.position) === "D") === defence).map(side);
    return Math.sqrt(mean(v.map((n) => (n - mean(v)) ** 2)));
  };
  const before = [width(true), width(false)];
  for (let y = 0; y < 10; y++, l.season++) {
    for (const [date, share] of Object.entries(x.growthDays(l.season))) {
      l.date = date;
      x.develop(l, share * 12);
    }
    x.reconsider(l);
  }
  const after = [width(true), width(false)];
  for (const i of [0, 1])
    assert.ok(after[i] > before[i] && after[i] < before[i] * 1.6, `${before} to ${after}`);
});
