// J25: what staff expected at each camp is kept as it was written.
const test = require("node:test");
const assert = require("node:assert/strict");
const f = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["core", "create", "growth", "peaks", "projections", "scouting", "season", "storage"].map(
        (n) => import(f + n + ".mts"),
      ),
    )),
    await import("../../scripts/quick.mjs"),
  );
const league = (x, seed = 3) =>
  x.createLeague({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed });
const own = (l) =>
  Object.values(l.players).filter(
    (p) => p.clubId === l.user && ["club", "minors", "rights"].includes(p.status),
  );
/** Plays until the next camp has opened */
async function toCamp(x, l) {
  const from = l.season;
  for (let i = 0; i < 120 && l.season === from; i++) {
    l.affiliate.schedule = [];
    l = (await x.advance(l, x.quickEngine, l.phase === "Free agency" ? "week" : "month")).league;
    if (l.draft && x.onClock(l)) l = x.runDraft(l, true);
    else if (x.blocker(l)) l = x.assistantRoster(l);
  }
  assert.equal(l.season, from + 1);
  return l;
}

test("each camp adds one estimate, and earlier ones stay as they were", async () => {
  const x = await load();
  let l = league(x);
  const project = x.projections(l);
  const first = structuredClone(l.scouting.peaks);
  for (const p of own(l)) {
    const { range, confidence } = project(p);
    if (!confidence) assert.equal(first[p.id], undefined, "a player who is done growing has none");
    else assert.deepEqual(first[p.id], [[l.season, ...range, confidence, []]]);
  }
  l = await toCamp(x, l);
  l = await toCamp(x, l);
  let followed = 0;
  for (const [id, years] of Object.entries(first)) {
    const now = l.scouting.peaks[id];
    if (!now) continue;
    assert.deepEqual(now[0], years[0], "the first estimate is untouched");
    if (now.length === 3) followed++;
    assert.deepEqual(
      now.map((y) => y[0]),
      [...new Set(now.map((y) => y[0]))].sort((a, b) => a - b),
    );
  }
  assert.ok(followed > 3, `${followed} players followed for three camps`);
  const notes = Object.values(l.scouting.peaks).flatMap((years) => years.flatMap((y) => y[4]));
  assert.ok(notes.length > 5, "staff say what they saw");
  const row = x.peakYears(l, l.players[Object.keys(l.scouting.peaks)[0]]);
  assert.equal(row[0].moved, null);
  const at = (low, high) => ({ range: [low, high] });
  assert.equal(x.movedInAll([at(70, 80), at(70, 81), at(70, 82)]), 1, "first against last");
  assert.equal(x.movedInAll([at(70, 80)]), null);
  x.checkLeague(JSON.parse(JSON.stringify(l)));
});
test("a later change in potential does not touch what was written", async () => {
  const x = await load(),
    l = league(x);
  const id = Object.keys(l.scouting.peaks)[0],
    before = structuredClone(x.peakYears(l, l.players[id]));
  l.players[id].potential = 99;
  assert.deepEqual(x.peakYears(l, l.players[id]), before);
  const copy = structuredClone(l.scouting.peaks);
  x.keepPeaks(l);
  assert.deepEqual(l.scouting.peaks, copy, "one estimate for each season");
});
test("only the user's players have a history", async () => {
  const x = await load(),
    l = league(x);
  for (const id of Object.keys(l.scouting.peaks)) assert.equal(l.players[id].clubId, l.user);
});
test("a career without a history opens and starts one at its next camp", async () => {
  const x = await load();
  let l = league(x);
  delete l.scouting.peaks;
  l = x.checkLeague(JSON.parse(JSON.stringify(l)));
  assert.equal(l.scouting.peaks, undefined);
  l = await toCamp(x, l);
  const years = Object.values(l.scouting.peaks);
  assert.ok(years.length > 5 && years.every((y) => y.length === 1 && y[0][0] === l.season));
});
test("a damaged history or injury count is refused", async () => {
  const x = await load(),
    l = league(x);
  const id = Object.keys(l.scouting.peaks)[0];
  const damaged = (change) => {
    const n = structuredClone(l);
    change(n);
    return () => x.checkLeague(n);
  };
  x.checkLeague(structuredClone(l));
  const history = /development history is damaged/;
  assert.throws(
    damaged((n) => (n.scouting.peaks = [])),
    history,
  );
  assert.throws(
    damaged((n) => (n.scouting.peaks.nobody = n.scouting.peaks[id])),
    history,
  );
  assert.throws(
    damaged((n) => (n.scouting.peaks[id] = [])),
    history,
  );
  assert.throws(
    damaged((n) => (n.scouting.peaks[id][0][1] = 120)),
    history,
  );
  assert.throws(
    damaged((n) => (n.scouting.peaks[id][0][0] = n.season + 1)),
    history,
  );
  assert.throws(
    damaged((n) => n.scouting.peaks[id].push(n.scouting.peaks[id][0])),
    history,
  );
  assert.throws(
    damaged((n) => (n.scouting.peaks[id][0][4] = "good")),
    history,
  );
  assert.throws(
    damaged((n) => (n.players[id].away = -1)),
    /days a player was hurt/,
  );
});
