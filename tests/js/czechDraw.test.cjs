const test = require("node:test");
const assert = require("node:assert/strict");
const load = (name) => require("../../src/renderer/sim/franchise/" + name + ".mts");
const { plain } = load("art");
const { backgroundCalendar, backgroundSeason } = load("backgroundRounds");
const { czechDraw } = load("czechDraw");
const { czechELJ, czechClubs } = load("czechELJ");
const { backgroundFixtures } = load("hockeyWorld");

const season = 2026;
const first = "2026-09-04";
const final = "2027-02-20";
const context = (date) => ({ season, date, config: { seed: 374 } });
const field = () => ({
  id: "czech-test",
  name: czechELJ,
  clubs: czechClubs.map((name, i) => ({ id: "c/" + ((i * 7) % 16), name, players: [] })),
});
const officialEight = [
  "HC Oceláři Třinec",
  "HC Dynamo Pardubice",
  "BYD Energie Karlovy Vary",
  "BK Mladá Boleslav",
  "HC Kometa Brno",
  "BANES Motor České Budějovice",
  "HC Škoda Plzeň",
  "HC Vítkovice Ridera",
].map(plain);

test("Czech ELJ first phase pairs all 16 clubs three times and preserves the eight home allocations", () => {
  const league = field();
  const { games, dates, draw } = backgroundCalendar(season, league);
  assert.equal(games, 45);
  assert.equal(new Set(dates).size, 45);
  assert.equal(dates[0], first);
  assert.equal(dates.at(-1), final);
  assert.deepEqual(draw.pairs(-1), []);
  assert.deepEqual(draw.pairs(45), []);

  const fixtures = backgroundFixtures(context("2026-09-03"), league);
  assert.equal(fixtures.length, 360);
  assert.equal(new Set(fixtures.map((f) => f.id)).size, 360);
  const meets = new Map();
  const homes = new Map();
  for (const date of dates) {
    const today = fixtures.filter((f) => f.date === date);
    assert.equal(today.length, 8);
    assert.equal(new Set(today.flatMap((f) => [f.home, f.away])).size, 16);
    for (const f of today) {
      assert.ok(f.home !== f.away);
      assert.equal(f.score, undefined);
      homes.set(f.home, (homes.get(f.home) ?? 0) + 1);
      const counterpart = [f.home, f.away].sort().join(":");
      const venues = meets.get(counterpart) ?? [];
      venues.push(f.home);
      meets.set(counterpart, venues);
    }
  }
  assert.equal(meets.size, 120);
  for (const venues of meets.values()) {
    assert.equal(venues.length, 3);
    assert.equal(new Set(venues).size, 2);
  }
  for (const club of league.clubs)
    assert.equal(homes.get(club.id), officialEight.includes(plain(club.name)) ? 23 : 22, club.name);
  const reversed = { ...league, clubs: [...league.clubs].reverse() };
  assert.deepEqual(backgroundFixtures(context("2026-09-03"), reversed), fixtures);
  const repeated = czechDraw(2027, league.clubs);
  assert.equal(repeated.dates[0], "2027-09-04");
  assert.equal(repeated.dates.at(-1), "2028-02-20");
});

test("Czech standings award 3/2/1/0 consistently with fixtures through the last first-phase game", () => {
  const league = field();
  const l = context("2027-03-28");
  const fixtures = backgroundFixtures(l, league);
  const { table, games } = backgroundSeason(l, league);
  assert.equal(games, 45);
  const expected = new Map(
    league.clubs.map((club) => [
      club.id,
      { team: club.id, gp: 0, w: 0, l: 0, otl: 0, gf: 0, ga: 0, pts: 0 },
    ]),
  );
  const finishes = { OT: 0, REG: 0 };
  for (const f of fixtures) {
    assert.ok(f.date <= final);
    const [a, b] = f.score;
    assert.notEqual(a, b);
    finishes[f.finish]++;
    for (const [id, gf, ga] of [
      [f.home, a, b],
      [f.away, b, a],
    ]) {
      const row = expected.get(id);
      row.gp++;
      row.gf += gf;
      row.ga += ga;
      if (gf > ga) {
        row.w++;
        row.pts += f.finish === "OT" ? 2 : 3;
      } else if (f.finish === "OT") {
        row.otl++;
        row.pts++;
      } else row.l++;
    }
  }
  assert.ok(finishes.OT > 0 && finishes.REG > 0);
  assert.ok(table.every((row) => row.gp === 45));
  for (const row of table) assert.deepEqual(row, expected.get(row.team));
  assert.equal(
    table.reduce((total, row) => total + row.pts, 0),
    1080,
  );
  assert.deepEqual(backgroundSeason(context(final), league).table, table);
  assert.equal(
    backgroundSeason(l, league, true).table.reduce((n, row) => n + row.gp, 0),
    0,
  );
  const firstDay = backgroundSeason(context(first), league, true).table;
  assert.ok(firstDay.every((row) => row.gp === 1));
  assert.equal(
    firstDay.reduce((total, row) => total + row.pts, 0),
    24,
  );
});

test("Incomplete, ambiguous and unknown Czech ELJ fields fail closed", () => {
  const league = field();
  const [a, b, ...rest] = league.clubs;
  for (const clubs of [
    league.clubs.slice(1),
    [{ ...a, id: b.id }, b, ...rest],
    [{ ...a, name: b.name }, b, ...rest],
    [{ ...a, name: "Unverified HC" }, b, ...rest],
    [{ ...a, id: "" }, b, ...rest],
  ]) {
    const malformed = { ...league, clubs, simulatedGames: 45 };
    assert.equal(czechDraw(season, clubs), undefined);
    assert.equal(backgroundCalendar(season, malformed).games, 0);
    assert.deepEqual(backgroundFixtures(context(final), malformed), []);
  }
  assert.equal(czechDraw(2025, league.clubs), undefined);
});

test("Other background leagues still use two points for all wins", () => {
  const league = { ...field(), name: "Other competition", simulatedGames: 30 };
  const { games, table } = backgroundSeason(context("2027-03-28"), league);
  assert.equal(games, 30);
  assert.ok(table.every((row) => row.pts === 2 * row.w + row.otl));
});
