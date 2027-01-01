const test = require("node:test");
const assert = require("node:assert/strict");
const load = (n) => require("../../src/renderer/sim/franchise/" + n + ".mts");
const { createLeague, defaultConfig } = load("create");
const { openCohorts } = load("cohorts");
const { addDays } = load("core");
const { destination, eligibilityFor } = load("draftEligibility");
const { backgroundRecorder } = load("backgroundEvidence");
const { checkLeague } = load("storage");
const { catalogue, seasonView } = load("hockeyWorld");
const { directory } = load("rosterDirectory");
const { swedenU20 } = load("swedenU20");
const { missingLeagueId } = load("realLeagues");
const { developmentSeasons, prospectDevelopment } = load("prospectDevelopment");
const { watch } = load("scoutViews");
const { savedOpinion } = load("viewerKnowledge");
const junior = missingLeagueId(swedenU20),
  senior = missingLeagueId("HockeyAllsvenskan");
const id = "cohort-2028-164z3sh";
const reload = (l) => checkLeague(JSON.parse(JSON.stringify(l)));
function fresh(seed = 27998) {
  const l = openCohorts(
    createLeague({
      ...defaultConfig(),
      clubs: 8,
      playoffClubs: 4,
      games: 28,
      seed,
      nhlRules: false,
    }),
  );
  l.realCompetitions = true;
  delete l.world;
  l.database = { [junior]: "full", [senior]: "full" };
  l.date = "2026-09-02";
  return l;
}
const play = (l, end) => {
  const record = backgroundRecorder();
  while (l.date < end) {
    l.date = addDays(l.date, 1);
    record(l);
  }
};
function listed(l) {
  const rows = directory(catalogue(l), l)
    .filter((e) => [junior, senior].includes(e.id))
    .flatMap((e) =>
      (seasonView(l, e).people ?? [])
        .filter((row) => row.p?.id === id)
        .map((row) => [e.name, row.line?.gp]),
    );
  assert.equal(rows.length, 1);
  return rows[0];
}
test("one simulated MoDo skater goes up and back, with distinct usage, identity and unchanged NHL rights", () => {
  let l = fresh();
  const initial = l.players[id],
    year = 2028;
  const eligibility = eligibilityFor(l, initial, year);
  l.scouting.knowledge[id] = 80;
  watch(l, initial, "scout", 88, 80);
  const observed = savedOpinion(l, id);
  play(l, "2026-11-01");
  const p = l.players[id];
  assert.equal(p.domestic[0].cover, true);
  assert.equal(destination(l, p).team, "MoDo Hockey U20");
  const juniorGames = p.appearances[0][3].length;
  assert.deepEqual(listed(l), [swedenU20, juniorGames]);
  play(l, "2026-11-02");
  assert.equal(destination(l, p).team, "MoDo");
  assert.equal(destination(l, l.players["cohort-2028-yl8odi"]).team, "MoDo Hockey U20");
  play(l, "2026-11-22");
  l = reload(l);
  const during = l.players[id];
  assert.deepEqual(listed(l), ["HockeyAllsvenskan", 3]);
  assert.equal(prospectDevelopment(l, during).assignment.club, "MoDo");
  assert.match(prospectDevelopment(l, during).selection, /November 23/);
  const history = structuredClone(during.appearances);
  backgroundRecorder()(l);
  assert.deepEqual(during.appearances, history);
  play(l, "2026-11-23");
  assert.equal(destination(l, during).team, "MoDo Hockey U20");
  play(l, "2026-12-15");
  assert.match(prospectDevelopment(l, during).selection, /Back with MoDo/);
  const rows = developmentSeasons(l, during);
  assert.equal(rows.length, 2);
  const old = rows.find((r) => r.league === swedenU20),
    pro = rows.find((r) => r.league === "HockeyAllsvenskan");
  assert.equal(old.minutes, 15);
  assert.equal(pro.minutes, 9);
  assert.equal(pro.gp, 3);
  assert.ok(old.gp > juniorGames);
  assert.deepEqual(listed(l), [swedenU20, old.gp]);
  const days = during.appearances.flatMap((row) => row[3]);
  assert.equal(new Set(days).size, old.gp + pro.gp);
  assert.equal(eligibilityFor(l, during, year), eligibility);
  assert.equal(during.status, "pool");
  assert.ok(!during.drafted && !during.clubId && !during.contract);
  assert.equal(savedOpinion(l, id).date, observed.date);
  assert.deepEqual(reload(l).players[id].appearances, during.appearances);
  assert.throws(() => {
    during.domestic[0].team = "Not a club";
    reload(l);
  }, /Domestic player/);
});
test("no registration from results, disabled leagues or a real identity", () => {
  for (const mode of ["results", "off", "real"]) {
    const l = fresh(),
      p = l.players[id];
    if (mode === "off") delete l.database[senior];
    else if (mode === "results") l.database[junior] = "results";
    else p.real = true;
    play(l, "2026-11-10");
    assert.equal(p.domestic, undefined);
    if (mode !== "off") assert.equal(p.appearances, undefined);
  }
});
test("the junior cohort can stay until 19 and then needs actual senior use to continue", () => {
  const l = fresh(),
    p = l.players[id];
  play(l, "2026-11-23");
  const first = structuredClone(p.appearances);
  for (const season of [2027, 2028]) {
    l.season = season;
    l.date = season + "-09-02";
    assert.equal(destination(l, p).team, "MoDo Hockey U20");
    play(l, season + "-09-20");
    assert.equal(p.domestic.at(-1).season, season);
  }
  assert.deepEqual(p.appearances.slice(0, first.length), first);
  l.season = 2029;
  l.date = "2029-09-03";
  assert.equal(destination(l, p), undefined);
  const r = p.domestic.at(-1);
  r.cover = true;
  assert.equal(destination(l, p), undefined);
  p.appearances = p.appearances.filter((row) => row[0] !== 2028);
  p.appearances.push(
    [2028, swedenU20, r.team, Array.from({ length: 24 }, (_, i) => 70 + i), [8, 5]],
    [2028, "HockeyAllsvenskan", "MoDo", [130, 140], [0, 1]],
  );
  assert.equal(destination(l, p).team, "MoDo");
  assert.equal(reload(l).players[id].id, id);
  l.season = 2030;
  l.date = "2030-09-03";
  assert.equal(destination(l, p), undefined);
  p.appearances.push([
    2029,
    "HockeyAllsvenskan",
    "MoDo",
    Array.from({ length: 10 }, (_, i) => 100 + i),
    [2, 2],
  ]);
  assert.equal(destination(l, p).team, "MoDo");
  p.contract = {};
  assert.equal(destination(l, p), undefined);
});

test("the 24 Swedish junior clubs use only the 21 catalogued senior associations", () => {
  const { clubNames } = load("realLeagues");
  const { pathFor } = load("domesticPath");
  const { registerJunior, reviewCover } = load("domesticSelection");
  const l = fresh();
  const shl = missingLeagueId("SHL");
  l.database[shl] = "full";
  const fields = new Map([
    [swedenU20, junior],
    ["SHL", shl],
    ["HockeyAllsvenskan", senior],
  ]);
  const waiting = [],
    selected = new Map();
  const clubs = clubNames(swedenU20);
  assert.equal(clubs.length, 24);
  l.date = "2026-11-01";
  for (const [i, team] of clubs.entries()) {
    const p = structuredClone(l.players[id]);
    p.id = "cohort-2028-club" + i;
    p.name = "Fixture " + i;
    l.players[p.id] = p;
    p.appearances = [[2026, swedenU20, team, [65, 69, 73, 77, 81, 85, 89, 93], [3, 4]]];
    registerJunior(l, p, swedenU20, team, fields);
    const path = pathFor(swedenU20, team, l.season);
    if (!path) {
      waiting.push(team);
      assert.equal(p.domestic, undefined);
      continue;
    }
    assert.ok(clubNames(path.senior.league).includes(path.senior.team));
    assert.equal(path.junior.team, path.association + " U20");
    assert.equal(destination(l, p).team, team);
    selected.set(p.id, path);
  }
  assert.deepEqual(waiting.sort(), ["Huddinge IK U20", "Sollentuna HC U20", "Tingsryds AIF U20"]);
  const targets = [...selected.values()].map((r) => r.senior);
  assert.equal(new Set(targets.map((r) => r.team)).size, 21);
  assert.equal(targets.filter((r) => r.league === "SHL").length, 14);
  assert.equal(targets.filter((r) => r.league === "HockeyAllsvenskan").length, 7);
  reviewCover(l, new Map());
  l.date = "2026-11-02";
  const saved = reload(l);
  const check = (key) => {
    const entries = directory(catalogue(saved), saved);
    const links = entries.flatMap(
      (e) =>
        e.field?.clubs.flatMap((c) =>
          c.players
            .filter((r) => selected.has(r.link?.player))
            .map((r) => [r.link.player, { league: e.name, team: c.name }]),
        ) ?? [],
    );
    assert.equal(links.length, selected.size);
    const byId = new Map(links);
    for (const [pid, path] of selected) {
      const p = saved.players[pid];
      assert.deepEqual(byId.get(pid), path[key]);
      assert.deepEqual(destination(saved, p), path[key]);
      assert.equal(p.status, "pool");
      assert.ok(!p.clubId && !p.contract && !p.drafted);
    }
  };
  check("senior");
  saved.date = "2026-11-23";
  check("junior");
});

test("Brynäs selects one generated skater for SHL cover only in Full and returns the same identity", () => {
  const pid = "cohort-2028-13x2a8p",
    shl = missingLeagueId("SHL");
  for (const mode of ["full", "results", "off"]) {
    const l = fresh(385);
    l.database = { [junior]: "full", ...(mode !== "off" && { [shl]: mode }) };
    play(l, "2026-11-22");
    const saved = reload(l),
      p = saved.players[pid];
    assert.equal(destination(saved, p).team, mode === "full" ? "Brynäs IF" : "Brynäs IF U20");
    const seniorLine = developmentSeasons(saved, p).find((r) => r.league === "SHL");
    assert.equal(seniorLine?.gp, mode === "full" ? 3 : undefined);
    play(saved, "2026-11-23");
    assert.equal(destination(saved, p).team, "Brynäs IF U20");
    const days = p.appearances.flatMap((a) => a[3]);
    assert.equal(days.length, new Set(days).size);
    assert.ok(!p.clubId && !p.contract && !p.drafted);
  }
});
