const test = require("node:test");
const assert = require("node:assert/strict");
const load = (file) => require("../../src/renderer/sim/franchise/" + file + ".mts");
const { backgroundCalendar, backgroundSeason } = load("backgroundRounds");
const { backgroundRecorder } = load("backgroundEvidence");
const { backgroundFixtures, catalogue, seasonView } = load("hockeyWorld");
const { directory } = load("rosterDirectory");
const { createLeague, defaultConfig } = load("create");
const { destination } = load("draftEligibility");
const { swedenGroup, swedenTeams, swedenU20 } = load("swedenU20");
const { clubNames } = load("realLeagues");
const { addDays } = load("core");

const season = 2026;
const config = { seed: 279, startYear: season };
const seasonEnd = "2027-02-27";
const context = (date) => ({ season, config, date });
function field() {
  return {
    id: "sweden-test",
    name: swedenU20,
    clubs: swedenTeams.split("|").map((entry, i) => {
      const variants = entry.split("=");
      return { id: "s/" + ((i * 5) % 24), name: variants[i % variants.length], players: [] };
    }),
  };
}

test("Two independent Swedish U20 groups play 44 rounds with two home and two away meetings", () => {
  const league = field();
  const calendar = backgroundCalendar(season, league);
  assert.equal(calendar.games, 44);
  assert.equal(new Set(calendar.dates).size, 44);
  assert.equal(calendar.dates[0], "2026-09-03");
  assert.equal(calendar.dates.at(-1), seasonEnd);
  const fixtures = backgroundFixtures(context("2026-09-02"), league);
  assert.equal(fixtures.length, 528);
  const clubs = new Map(league.clubs.map((club) => [club.id, swedenGroup(club.name)]));
  assert.equal(new Set(clubs.values()).size, 2);
  const visits = new Map();
  for (const [i, date] of calendar.dates.entries()) {
    const round = fixtures.filter((f) => f.date === date);
    assert.equal(round.length, 12);
    assert.equal(new Set(round.flatMap((f) => [f.home, f.away])).size, 24);
    for (const f of round) {
      assert.equal(clubs.get(f.home), clubs.get(f.away));
      assert.ok(f.id.startsWith("sweden-test/" + i + "/"));
      assert.equal(f.score, undefined);
      const key = f.home + ">" + f.away;
      visits.set(key, (visits.get(key) ?? 0) + 1);
    }
  }
  assert.equal(visits.size, 264);
  assert.ok([...visits.values()].every((count) => count === 2));
  const reversed = { ...league, clubs: [...league.clubs].reverse() };
  assert.deepEqual(backgroundFixtures(context("2026-09-02"), reversed), fixtures);
});

test("Swedish U20 fixture scores, points and today-only records use the same group draw", () => {
  const league = field();
  const entry = { kind: "local", field: league };
  for (const date of ["2026-09-02", "2026-09-03", "2026-12-14", seasonEnd, "2027-03-28"]) {
    const l = { ...context(date), players: {} };
    const view = seasonView(l, { ...entry });
    assert.equal(view.games, 44);
    assert.equal(view.total, 528);
    assert.match(view.rules, /September 3 to February 27.*Norra.*S.dra.*No postseason/);
    const totals = new Map(
      league.clubs.map((c) => [c.id, { gp: 0, w: 0, l: 0, otl: 0, gf: 0, ga: 0, pts: 0 }]),
    );
    const today = backgroundSeason(l, league, true);
    const dayGames = new Map();
    for (const f of view.fixtures) {
      assert.equal(Boolean(f.score), f.date <= date);
      if (!f.score) continue;
      for (const [id, gf, ga] of [
        [f.home, f.score[0], f.score[1]],
        [f.away, f.score[1], f.score[0]],
      ]) {
        const sum = totals.get(id);
        sum.gp++;
        sum.gf += gf;
        sum.ga += ga;
        if (gf > ga) {
          sum.w++;
          sum.pts += 2;
        } else if (f.finish === "OT") {
          sum.otl++;
          sum.pts++;
        } else sum.l++;
        if (f.date === date) dayGames.set(id, { gf, ga });
      }
    }
    for (const { id, ...stats } of view.table) assert.deepEqual(stats, totals.get(id));
    for (const { team, gp, gf, ga } of today.table) {
      const scored = dayGames.get(team);
      assert.equal(gp, scored ? 1 : 0);
      assert.deepEqual({ gf, ga }, scored ?? { gf: 0, ga: 0 });
    }
    const counted = [...totals.values()].reduce((n, t) => n + t.gp, 0) / 2;
    assert.equal(view.played, counted);
    if (date >= seasonEnd) assert.ok(view.table.every((t) => t.gp === 44));
  }
});

test("A partial or unrecognized Swedish group cannot turn into an inter-group schedule", () => {
  const valid = field();
  for (const clubs of [
    valid.clubs.slice(1),
    [{ ...valid.clubs[0], name: "Unknown junior team" }, ...valid.clubs.slice(1)],
    [{ ...valid.clubs[0], id: valid.clubs[1].id }, ...valid.clubs.slice(1)],
  ]) {
    const invalid = { ...valid, clubs };
    assert.deepEqual(backgroundFixtures(context(seasonEnd), invalid), []);
    assert.equal(backgroundSeason(context(seasonEnd), invalid).games, 0);
  }
});

test("Early September observation records one modeled Swedish junior appearance only in Full", () => {
  const l = createLeague({ ...defaultConfig(), clubs: 8, games: 28, playoffClubs: 4, seed: 279 });
  Object.assign(l, { realCompetitions: true, date: "2026-09-03" });
  const p = Object.values(l.players).find((p) => p.status === "pool" && p.position === "C");
  assert.ok(p);
  Object.assign(p, { nation: "SWE", birth: "2009-01-01" });
  const where = destination(l, p);
  assert.equal(where.league, swedenU20);
  assert.ok(clubNames(swedenU20).includes(where.team));
  const entry = directory(catalogue(l), l).find((e) => e.name === swedenU20);
  assert.equal(entry.group, "Junior");
  assert.equal(entry.country, "SWE");
  const loaded = { ...l, database: { [entry.id]: "full" } };
  const view = seasonView(loaded, entry);
  assert.equal(view.people.filter((r) => r.id === p.id).length, 1);
  assert.equal(view.played, 12);

  for (const database of [{}, { [entry.id]: "results" }]) {
    backgroundRecorder()({ ...l, database });
    assert.equal(p.appearances, undefined);
  }
  const observe = backgroundRecorder();
  loaded.date = "2026-09-02";
  observe(loaded);
  assert.equal(p.appearances, undefined);
  loaded.date = "2026-09-03";
  observe(loaded);
  observe(loaded);
  loaded.date = "2026-09-04";
  observe(loaded);
  assert.deepEqual(
    p.appearances.map(([year, name, team, days]) => [
      year,
      name,
      team,
      days.map((day) => addDays(year + "-07-01", day)),
    ]),
    [[season, swedenU20, where.team, ["2026-09-03"]]],
  );
});
