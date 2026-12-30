// J34: what the medical staff say about an injury, and what they do not give away.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "medical", "agenda"].map((n) => import(f + n + ".mts")),
    )),
  );
const league = (x) => x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, seed: 3 });
const rate = (l, rating) => {
  for (const s of l.staff) if (s.clubId === l.user && s.role === "Trainer") s.rating = rating;
};
/** Everyone on the user's club with the same injury, from today */
const hurt = (x, l, days, description = "Shoulder") =>
  Object.values(l.players).map((p) => ({
    ...p,
    clubId: l.user,
    injury: { description, until: x.addDays(l.date, days), days },
  }));

test("a better trainer gives a narrower window, and most windows hold the day", async () => {
  const x = await load(),
    l = league(x),
    list = hurt(x, l, 30);
  const measure = (rating) => {
    rate(l, rating);
    const all = list.map((p) => x.medical(l, p));
    return {
      width: all.reduce((n, m) => n + x.daysBetween(...m.main.window), 0) / all.length,
      off: all.reduce((n, m) => n + Math.abs(m.main.days - 30), 0) / all.length,
      right:
        all.filter(({ main: { window: w } }, i) => {
          const day = list[i].injury.until;
          return w[0] <= day && day <= w[1];
        }).length / all.length,
      split: all.filter((m) => m.split).length / all.length,
    };
  };
  const weak = measure(45),
    good = measure(90);
  assert.ok(weak.width > good.width * 2, `${weak.width} and ${good.width}`);
  assert.ok(weak.off > good.off * 2, `${weak.off} and ${good.off}`);
  for (const m of [weak, good]) assert.ok(m.right > 0.68 && m.right < 0.95, `right ${m.right}`);
  assert.ok(weak.split > 0.2, `they can disagree: ${weak.split}`);
});
test("a report only changes at a check, and never names a day that has passed", async () => {
  const x = await load(),
    l = league(x),
    start = l.date;
  let changes = 0;
  for (const p of hurt(x, l, 40).slice(0, 60)) {
    let last = null;
    for (let t = 0; t < 40; t++) {
      l.date = x.addDays(start, t);
      const m = x.medical(l, p);
      assert.ok(m.checked <= l.date && m.next > l.date);
      for (const o of [m.main, m.doctor]) {
        assert.ok(o.window[0] > l.date && o.window[0] <= o.window[1]);
        assert.ok(o.days >= 1);
      }
      if (last && last.checked === m.checked) {
        const later = (d) => (d > l.date ? d : x.addDays(l.date, 1));
        assert.deepEqual(m.main.window, last.main.window.map(later));
      } else if (last) changes++;
      last = m;
    }
    l.date = p.injury.until;
    assert.equal(x.medical(l, p), null, "healthy again on the day itself");
    assert.deepEqual(x.conditionsOf(l, p), []);
    l.date = start;
  }
  assert.ok(changes > 120, `${changes} checks`);
});
test("no estimate runs past nine months, whoever makes it", async () => {
  const x = await load(),
    l = league(x);
  rate(l, 40);
  for (const p of hurt(x, l, 220, "Torn ligament"))
    for (const q of [p, { ...p, clubId: l.clubs.find((c) => c.id !== l.user).id }])
      assert.ok(x.daysBetween(l.date, x.medical(l, q).main.window[1]) <= 270);
});
test("nobody is cleared with a head injury, and a second injury never keeps a player out longer", async () => {
  const x = await load(),
    l = league(x),
    start = l.date;
  let second = 0;
  for (const [text, days] of [
    ["Concussion", 16],
    ["Torn ligament", 120],
    ["Broken hand", 38],
    ["Bruised foot", 12],
    ["Something new", 20],
  ])
    for (const p of hurt(x, l, days, text).slice(0, 80)) {
      const all = x.conditionsOf(l, p);
      assert.equal(all[0].until, p.injury.until);
      for (const c of all) assert.ok(c.until <= p.injury.until && c.clearedFrom <= c.until);
      second += all.length - 1;
      if (/Conc|Torn/.test(text))
        for (let t = 0; t < days; t += 3) {
          l.date = x.addDays(start, t);
          assert.equal(x.medical(l, p).cleared, false, text);
        }
      if (text === "Broken hand") {
        l.date = start;
        assert.equal(x.medical(l, p).cleared, false);
      }
      l.date = start;
      if (text === "Bruised foot") assert.equal(x.medical(l, p).cleared, true);
    }
  assert.ok(second > 20 && second < 100, `${second} of 400`);
});
test("a secondary rib bruise affects the upper body without changing its clearance date", async () => {
  const x = await load(),
    l = league(x);
  const ribs = hurt(x, l, 30)
    .flatMap((p) => x.conditionsOf(l, p).slice(1))
    .find((c) => c.description === "Bruised ribs");
  assert.ok(ribs);
  assert.equal(ribs.place, "Upper body");
  assert.equal(ribs.clearedFrom, l.date);
});
test("a report draws no luck, writes nothing, and works for injuries from older careers", async () => {
  const x = await load(),
    l = league(x),
    p = x.roster(l, l.user)[0];
  p.injury = { description: "Knee", until: x.addDays(l.date, 9) };
  const before = JSON.stringify(l);
  const m = x.medical(l, p);
  assert.deepEqual(x.medical(l, p), m);
  assert.ok(x.talk(p, m).wish && x.talk(p, m).advice);
  assert.match(x.backText(l, p), /^[A-Z][a-z]{2} \d+/);
  x.agenda(l);
  assert.equal(JSON.stringify(l), before);
  // A setback moves the date, and the report follows.
  p.injury = { ...p.injury, days: 20, slipped: true };
  assert.equal(x.medical(l, p).conditions.length, 1);
  // For another club only one view is known.
  const other = x.roster(l, l.clubs.find((c) => c.id !== l.user).id)[0];
  other.injury = { description: "Knee", until: x.addDays(l.date, 9), days: 9 };
  assert.equal(x.medical(l, other).doctor, undefined);
});
test("no page shows the true day of a return", () => {
  const dir = path.resolve(__dirname, "../../src/renderer/sim");
  for (const at of ["pages", "ui"])
    for (const name of fs.readdirSync(path.join(dir, at))) {
      const text = fs.readFileSync(path.join(dir, at, name), "utf8");
      assert.doesNotMatch(text, /injury!?\??\.until/, name);
    }
});
