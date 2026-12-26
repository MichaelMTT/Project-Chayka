// J8: more scouting gives narrower ranges and better picks, and never the true ratings.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "scouting"].map((n) => import(f + n + ".mts")),
    )),
  );
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const league = (x, seed = 7) => x.createLeague({ ...x.defaultConfig(), seed });
const scouts = (l) => l.staff.filter((s) => s.clubId === l.user && s.role === "Scout");
const days = (x, l, n) => {
  for (let i = 0; i < n; i++) x.scoutDay(l);
};
const width = (x, l, list) =>
  mean(
    list.map((p) => {
      const [low, high] = x.report(l, p).ceiling;
      return high - low;
    }),
  );

test("ranges narrow where scouts work, and faster with fewer prospects to watch", async () => {
  const x = await load(),
    l = league(x);
  const nation = "SWE",
    here = x.covered(l, nation),
    rest = x.prospects(l).filter((p) => p.nation !== nation);
  assert.ok(here.length > 5);
  const before = [width(x, l, here), width(x, l, rest)];
  for (const s of scouts(l)) l.scouting.assigned[s.id] = nation;
  days(x, l, 20);
  assert.ok(width(x, l, here) < before[0] - 6, `${before[0]} to ${width(x, l, here)}`);
  assert.equal(width(x, l, rest), before[1]);
});
test("a range holds the true rating but never closes on it, however long scouts work", async () => {
  const x = await load(),
    l = league(x);
  days(x, l, 900);
  for (const p of x.prospects(l)) {
    const r = x.report(l, p);
    for (const [[low, high], v] of [
      [r.now, x.overall(p)],
      [r.ceiling, p.potential],
    ]) {
      assert.ok(low <= v && v <= high, `${p.id}: ${v} in ${low} to ${high}`);
      assert.ok(high > low);
    }
  }
});
test("when everyone on the shortlist is known, a scout helps out everywhere", async () => {
  const x = await load(),
    l = league(x);
  const [one] = x.prospects(l);
  l.scouting.list = [one.id];
  for (const s of scouts(l)) l.scouting.assigned[s.id] = "Shortlist";
  days(x, l, 60);
  assert.ok(l.scouting.knowledge[one.id] >= x.DONE);
  const others = Object.keys(l.scouting.knowledge).filter((id) => id !== one.id);
  assert.ok(others.length > 50, `${others.length} others`);
});
test("how quickly a prospect learns shows only after thorough scouting, and is right", async () => {
  const x = await load(),
    l = league(x);
  const list = x.prospects(l);
  assert.ok(list.every((p) => x.report(l, p).learns === null));
  for (const p of list) l.scouting.knowledge[p.id] = x.TELLS;
  const by = (word) => list.filter((p) => x.report(l, p).learns === word).map((p) => x.learning(p));
  assert.ok(Math.min(...by("Quickly")) > 0.4 && Math.max(...by("Slowly")) < -0.4);
  assert.ok(by("Usual").length > 40);
});
test("better scouting drafts better players", async () => {
  const x = await load();
  // What a pick will be worth: the ceiling, and how far learning is likely to move it
  const worth = (rating, where) => {
    const out = [];
    for (let seed = 1; seed <= 24; seed++) {
      let l = league(x, seed * 11);
      l.players = Object.fromEntries(x.prospects(l).map((p) => [p.id, p]));
      for (const s of scouts(l)) s.rating = rating;
      if (!rating) l.staff = l.staff.filter((s) => s.role !== "Scout" || s.clubId !== l.user);
      days(x, l, 90);
      if (where === "Shortlist") {
        const rank = new Map(x.prospects(l).map((p) => [p, x.report(l, p).rank]));
        l.scouting.list = [...rank.keys()]
          .sort((a, b) => rank.get(b) - rank.get(a))
          .slice(0, 40)
          .map((p) => p.id);
        for (const s of scouts(l)) l.scouting.assigned[s.id] = "Shortlist";
      }
      days(x, l, 170);
      l.scouting.list = [];
      const order = l.clubs.map((c) => c.id).filter((id) => id !== l.user);
      order.splice(15, 0, l.user);
      l.draft = { order, made: [] };
      l = x.runDraft(l, true);
      for (const m of l.draft.made)
        if (m.clubId === l.user) {
          const p = l.players[m.playerId];
          out.push(p.potential + x.learning(p) * 4);
        }
    }
    return mean(out);
  };
  const none = worth(0),
    usual = worth(66),
    best = worth(90, "Shortlist");
  assert.ok(usual > none + 0.3, `${usual} with scouts, ${none} without`);
  assert.ok(best > usual + 0.5, `${best} with the best, ${usual} usually`);
});
