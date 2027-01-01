const { test } = require("node:test");
const assert = require("node:assert/strict");
const setup = async (position = "C", skill = 100) => {
  const root = "../../src/renderer/sim/franchise/";
  const x = Object.assign(
    {},
    ...(await Promise.all(
      [
        "create",
        "core",
        "attributeEvidence",
        "proScouting",
        "storage",
        "cohorts",
        "scoutViews",
      ].map((name) => import(root + name + ".mts")),
    )),
  );
  const l = x.createLeague({
    ...x.defaultConfig(),
    seed: 149,
    clubs: 8,
    games: 84,
    playoffClubs: 4,
  });
  l.date = "2027-01-10";
  l.phase = "Regular season";
  const p = Object.values(l.players).find(
    (p) => p.clubId !== l.user && p.status === "club" && p.position === position && p.contract,
  );
  for (const s of l.staff) if (s.role === "Scout" && s.clubId === l.user) s.rating = skill;
  const line = (l.stats[p.id] = {
    clubId: p.clubId,
    season: l.season,
    playoffs: false,
    toi: 40 * 60 * (position === "G" ? 56 : 18),
    gp: 40,
    g: 25,
    a: 20,
    sog: 200,
    fow: 200,
    fol: 150,
    sa: 1000,
    ga: 74,
  });
  const view = (s = l) => x.attributeEvidence(s, s.players[p.id]);
  return { x, l, p, line, view };
};
test("Public samples advance separately, without a hidden attribute or overall read", async () => {
  const { p, line, view } = await setup();
  Object.defineProperty(p, "ratings", {
    get() {
      throw Error("private read");
    },
  });
  Object.defineProperty(p, "potential", {
    get() {
      throw Error("private read");
    },
  });
  line.sog = 20;
  line.fol = 0;
  line.fow = 0;
  assert.deepEqual(
    view().rows.map((r) => r.label),
    ["?", "?"],
  );
  line.sog = 70;
  line.g = 6;
  line.fow = 80;
  line.fol = 80;
  assert.match(view().rows[0].label, /^[A-E]$/);
  assert.match(view().rows[1].label, /^\d+\u2013\d+$/);
  line.fow = NaN;
  assert.equal(view().rows[1].label, "?");
  line.playoffs = true;
  assert.equal(view(), null);
});
test("Dated club review is frozen, fades, survives reload and cannot be rerolled", async () => {
  const { x, l, p, view } = await setup();
  const publicView = view();
  const seen = x.reviewPro(l, p.id);
  const fresh = view(seen);
  assert.ok(fresh.rows.every((r) => r.label.startsWith("~")));
  assert.equal(x.reviewPro(seen, p.id), seen);
  assert.equal(seen.rng, l.rng);
  const copy = x.checkLeague(JSON.parse(JSON.stringify(seen)));
  copy.stats[p.id].g = 0;
  copy.stats[p.id].gp++;
  assert.deepEqual(view(copy), fresh);
  copy.date = x.addDays(l.date, x.lookDays);
  assert.equal(view(copy).source, "Aging review");
  assert.ok(!view(copy).rows[0].label.startsWith("~"));
  copy.date = x.addDays(l.date, 2 * x.lookDays);
  assert.equal(view(copy).source, "Public results");
  const switched = structuredClone(seen);
  switched.user = l.clubs.find((c) => c.id !== l.user && c.id !== p.clubId).id;
  assert.deepEqual(view(switched), publicView);
  const old = structuredClone(seen);
  delete old.scouting.proSamples;
  assert.deepEqual(view(x.checkLeague(old)), publicView);
  x.carryReports(seen);
  assert.equal(seen.scouting.proSamples, undefined);
});
test("Weak reports stay ranges, goalies use shots against, malformed samples fail closed", async () => {
  const { x, l, p, line, view } = await setup("G", 30);
  const seen = x.reviewPro(l, p.id);
  assert.equal(view(seen).rows.length, 1);
  assert.match(view(seen).rows[0].label, /^\d+\u2013\d+$/);
  line.g = 5000;
  assert.deepEqual(view().rows[0].label, view(seen).rows[0].label);
  line.ga = 2000;
  assert.equal(view().rows[0].label, "?");
  const broken = structuredClone(seen);
  broken.scouting.proSamples[p.id].saves = [20, 10];
  assert.throws(() => x.checkLeague(broken), /sample/);
  p.clubId = l.user;
  assert.equal(view(), null);
});

test("Draft history masks rival peaks, current grades and ranking ties", async () => {
  const { l, p, line } = await setup();
  const { viewerKnowledge } = await import("../../src/renderer/sim/franchise/viewerKnowledge.mts");
  const { redraft } = await import("../../src/renderer/sim/franchise/legacy.mts");
  const q = Object.values(l.players).find(
    (q) =>
      q.id !== p.id &&
      q.status === "club" &&
      q.contract &&
      q.clubId !== l.user &&
      q.position === p.position,
  );
  for (const [i, a] of [p, q].entries()) {
    a.drafted = { year: 2019, overall: 2 - i, clubId: a.clubId };
    l.stats[a.id] = { ...line };
  }
  const shown = () =>
    redraft(l, 2019, viewerKnowledge)
      .filter((r) => r.p === q || r.p === p)
      .map(({ p, best, current, label }) => [p.id, best, current, label]);
  const prior = shown();
  assert.equal(prior[0][0], q.id);
  assert.ok(prior.every((r) => r[1] === null && r[2] !== null && String(r[2]) !== r[3]));
  p.growth = [{ overall: 99 }];
  for (const key of Object.keys(p.ratings)) p.ratings[key] = 99;
  assert.deepEqual(shown(), prior);
  delete l.stats[p.id];
  p.career = [{ ...line, season: 2019, gp: 1 }];
  assert.equal(shown().find((row) => row[0] === p.id)[1], null);
});

test("a no-game request cannot give repeat-observation credit to the first pro sample", async () => {
  for (const position of ["C", "G"]) {
    const { x, l, p, view } = await setup(position, 80);
    const empty = structuredClone(l);
    empty.date = x.addDays(l.date, -45);
    delete empty.stats[p.id];
    const request = x.reviewPro(empty, p.id);
    assert.equal(x.proReport(request, p.id).games, 0);
    const next = x.checkLeague(JSON.parse(JSON.stringify(request)));
    next.date = l.date;
    next.stats[p.id] = structuredClone(l.stats[p.id]);
    const first = x.reviewPro(l, p.id);
    const repeated = x.reviewPro(next, p.id);

    assert.ok(view(first).rows.every((r) => !r.label.startsWith("~")));
    assert.deepEqual(view(repeated), view(first));
    assert.deepEqual(x.proReport(repeated, p.id), x.proReport(first, p.id));
    assert.equal(x.reviewPro(repeated, p.id), repeated);
    repeated.date = x.addDays(l.date, 45);
    repeated.stats[p.id].gp++;
    const unchanged = x.reviewPro(repeated, p.id);
    assert.ok(view(unchanged).rows.every((r) => !r.label.startsWith("~")));
    if (position === "G") repeated.stats[p.id].sa++;
    else {
      repeated.stats[p.id].sog++;
      repeated.stats[p.id].fol++;
    }
    const renewed = x.reviewPro(repeated, p.id);
    assert.equal(x.proReport(renewed, p.id).looks, 2);
    assert.ok(view(renewed).rows.every((r) => r.label.startsWith("~")));
    assert.equal(renewed.rng, l.rng);
  }
});

test("a prior shooting review cannot grant repeat credit on the first faceoff sample", async () => {
  const { x, l, p, line, view } = await setup("C", 80);
  const original = structuredClone(line);
  Object.assign(line, { gp: 15, sog: 70, g: 7, fow: 0, fol: 0 });
  const early = x.reviewPro(l, p.id);
  assert.equal(view(early).rows[1].label, "?");
  const next = x.checkLeague(JSON.parse(JSON.stringify(early)));
  next.date = x.addDays(next.date, x.lookDays);
  next.stats[p.id] = original;
  const renewed = x.reviewPro(next, p.id);
  assert.equal(x.proReport(renewed, p.id).looks, 2);
  assert.match(view(renewed).rows[0].label, /^~/);
  assert.match(view(renewed).rows[1].label, /^\d+\u2013\d+$/);
  const saved = x.checkLeague(JSON.parse(JSON.stringify(renewed)));
  assert.deepEqual(view(saved), view(renewed));
  const old = structuredClone(saved);
  delete old.scouting.proSamples[p.id].repeated;
  assert.ok(view(x.checkLeague(old)).rows.every((r) => !r.label.startsWith("~")));
  const damaged = structuredClone(saved);
  damaged.scouting.proSamples[p.id].repeated = ["saves"];
  assert.throws(() => x.checkLeague(damaged), /sample/);
  saved.date = x.addDays(saved.date, x.lookDays);
  saved.stats[p.id].gp++;
  saved.stats[p.id].fow++;
  assert.ok(view(x.reviewPro(saved, p.id)).rows.every((r) => r.label.startsWith("~")));
});
