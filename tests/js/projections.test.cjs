const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const path = require("node:path");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "projections", "scoutViews", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
  );
const league = (x, seed = 26) => x.createLeague({ ...x.defaultConfig(), seed });
const digest = (v) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const ownScouts = (l) => l.staff.filter((s) => s.role === "Scout" && s.clubId === l.user);
const span = ([low, high]) => (low === high ? String(low) : `${low}–${high}`);

test("projections are deterministic across a save round trip and leave the league and RNG alone", async () => {
  const x = await load();
  const l = league(x);
  const before = digest(l);
  const snapshot = (career) => Object.values(career.players).map(x.projections(career));
  const guarded = new Proxy(l, {
    get(target, key) {
      assert.notEqual(key, "rng", "projections must not read the simulation RNG");
      return Reflect.get(target, key);
    },
  });
  const first = snapshot(guarded);
  assert.deepEqual(snapshot(l), first);
  assert.deepEqual(snapshot(x.checkLeague(JSON.parse(JSON.stringify(l)))), first);
  assert.equal(digest(l), before);
});

test("the scout average and fallback are prepared once for a set of players", async () => {
  const x = await load();
  const l = league(x);
  const scouts = ownScouts(l);
  assert.ok(scouts.length >= 2);
  for (const scout of scouts) scout.rating = 60;
  const players = Object.values(l.players);
  const expected = players.map(x.projections(l));
  scouts[0].rating = 40;
  scouts[1].rating = 80;
  const project = x.projections(l);
  l.staff = l.staff.filter((s) => !scouts.includes(s));
  assert.deepEqual(players.map(project), expected);
  assert.deepEqual(players.map(x.projections(l)), expected);
});

test("settled and retired players show their overall and all ranges respect the rating scale", async () => {
  const x = await load();
  const l = league(x);
  const project = x.projections(l);
  const players = Object.values(l.players);
  for (const p of players) {
    const now = x.overall(p);
    const r = project(p);
    const [low, high] = r.range;
    if (x.ageOf(l, p) >= x.settled(p))
      assert.deepEqual(r, { range: [now, now], middle: now, confidence: null, learns: 0 });
    else {
      assert.ok(low >= now && high <= 99 && (high > low || now === 99));
      assert.equal(r.middle, (low + high) / 2);
    }
  }
  const young = players.find((p) => x.ageOf(l, p) < x.settled(p));
  const now = x.overall(young);
  assert.deepEqual(project({ ...young, status: "retired" }), {
    range: [now, now],
    middle: now,
    confidence: null,
    learns: 0,
  });
  const elite = {
    ...young,
    ratings: Object.fromEntries(Object.keys(young.ratings).map((k) => [k, 99])),
  };
  assert.deepEqual(project(elite).range, [99, 99]);
});

test("better scouts miss less often for under-24 players, at home and elsewhere", async (t) => {
  const x = await load();
  const leagues = [1, 2, 3].map((seed) => league(x, seed));
  const results = [40, 65, 90].map((rating) => {
    const own = { hits: 0, total: 0 };
    const others = { hits: 0, total: 0 };
    for (const l of leagues) {
      for (const scout of ownScouts(l)) scout.rating = rating;
      const project = x.projections(l);
      for (const p of Object.values(l.players)) {
        if (p.status === "pool" || p.status === "retired" || x.ageOf(l, p) >= 24) continue;
        const group = p.clubId === l.user ? own : others;
        const [low, high] = project(p).range;
        const level = x.likely(l, p);
        group.total++;
        if (low <= level && level <= high) group.hits++;
      }
    }
    const rate = ({ hits, total }) => `${hits}/${total} (${((100 * hits) / total).toFixed(1)}%)`;
    t.diagnostic(`Rating ${rating}: own ${rate(own)}, others ${rate(others)}`);
    return { own, others };
  });
  for (const group of ["own", "others"]) {
    const [low, medium, high] = results.map((r) => r[group].hits / r[group].total);
    assert.ok(low < medium && medium < high, group);
    assert.ok(low < 1, `some ${group} projections miss`);
  }
});

test("camp changes the review and learning estimate while the same blind spot carries over", async () => {
  const x = await load();
  const l = league(x);
  for (const scout of ownScouts(l)) scout.rating = 40;
  const p = Object.values(l.players).find((p) => p.clubId !== l.user && p.position !== "G");
  p.birth = `${l.season - 18}-07-01`;
  p.potential = 80;
  for (const k of Object.keys(p.ratings)) p.ratings[k] = 60;
  const key = [l.id, l.config.seed, `club:${l.user}`, p.id];
  const blind = 5 * x.scoutNormal(...key, "blind");
  const first = x.projections(l)(p);
  l.date = x.addDays(l.date, 1);
  assert.deepEqual(x.projections(l)(p), first);

  // Keep age and ratings fixed to isolate the effect of the review year.
  const ranges = new Set();
  const learning = new Set();
  for (let i = 0; i < 4; i++, l.season++) {
    const centre = 80 + blind + 6 * x.scoutNormal(...key, "review", l.season);
    const low = x.clamp(Math.round(centre - 7.5), 60, 98);
    const high = x.clamp(Math.round(centre + 7.5), low + 1, 99);
    const r = x.projections(l)(p);
    assert.deepEqual(r.range, [low, high]);
    assert.equal(
      r.learns,
      x.clamp(x.learnsIn(p, l.season) + 0.55 * x.scoutNormal(...key, "learns", l.season), -1, 1),
    );
    ranges.add(span(r.range));
    learning.add(r.learns);
  }
  assert.ok(ranges.size > 1);
  assert.ok(learning.size > 1);
});

test("the camp review gives the same players and RNG digest (new rules in J27)", async () => {
  const x = await load();
  const l = league(x);
  await require("./legacyAbilityInputs.cjs")(l);
  l.date = `${l.season}-09-10`;
  x.reconsider(l);
  assert.equal(
    digest([l.players, l.rng]),
    "1bcf4c64a93dddc9052d1c179ecb9197bf3b5b9d236686a0bcbf06ecdf5357c9",
  );
});

test("the profile, spotlight and roster development table show the projection", async () => {
  const x = await load();
  const l = league(x);
  const project = x.projections(l);
  const truth = (p) => span([x.likely(l, p), x.ceilingOf(l, p)]);
  const p = Object.values(l.players).find(
    (p) =>
      p.clubId === l.user &&
      p.status === "club" &&
      project(p).confidence &&
      span(project(p).range) !== truth(p),
  );
  assert.ok(p, "need a projection distinct from the true pair");
  const { range, confidence, middle } = project(p);
  const shown = span(range);
  const { createServer } = await import("vite");
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const server = await createServer({
    root: path.join(__dirname, "../.."),
    configFile: false,
    logLevel: "error",
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  });
  try {
    const sim = "/src/renderer/sim/";
    const { PlayerPage } = await server.ssrLoadModule(sim + "pages/PlayerPage.tsx");
    const { Roster } = await server.ssrLoadModule(sim + "pages/Roster.tsx");
    const { Spotlight } = await server.ssrLoadModule(sim + "ui/PlayerCard.tsx");
    const { potentialCol } = await server.ssrLoadModule(sim + "ui/bits.tsx");
    const { useFranchise } = await server.ssrLoadModule(sim + "ui/store.ts");
    useFranchise.getInitialState().tab.Roster = "Development";
    const draw = (Page, props) => renderToStaticMarkup(createElement(Page, props));
    const page = draw(PlayerPage, { l, p });
    for (const html of [page, draw(Spotlight, { l, p })]) {
      assert.ok(html.includes(`<dt>Potential</dt><dd>${shown}</dd>`));
      assert.ok(html.includes(`<dt>Confidence</dt><dd>${confidence}</dd>`));
      assert.ok(!html.includes(truth(p)));
    }
    // The graph is on the Statistics tab of the page.
    assert.ok(draw(PlayerPage, { l, p, first: "Statistics" }).includes(`Projected peak ${shown}`));
    const settled = Object.values(l.players).find(
      (p) => p.status === "club" && !project(p).confidence,
    );
    assert.doesNotMatch(
      draw(PlayerPage, { l, p: settled, first: "Statistics" }),
      /Projected peak|<dt>Confidence<\/dt>/,
    );

    const roster = draw(Roster, { l });
    const table = roster.match(/aria-label="Development".*?<tbody>(.*?)<\/tbody>/)[1];
    const row = table.match(/<tr\b.*?<\/tr>/g).find((row) => row.includes(`>${p.name}</button>`));
    assert.ok(row, "the player's row should be visible");
    const gain = Math.round(Math.max(0, middle - x.overall(p)));
    assert.ok(row.replace(/ data-col="[^"]*"/g, "").includes(`<td>${shown}</td><td>${gain}</td>`));
    assert.ok(!row.includes(truth(p)));
    assert.equal(potentialCol(l).value({ p }), range[0] + range[1]);
  } finally {
    await server.close();
  }
});
