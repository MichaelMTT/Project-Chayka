const test = require("node:test");
const assert = require("node:assert/strict");
const { finnishDraw } = require("../../src/renderer/sim/franchise/finnishDraw.mts");
const { finnishClubs } = require("../../src/renderer/sim/franchise/finnishU20.mts");

const clubs = finnishClubs.map((name, i) => ({ id: "fin/" + ((i * 7) % 18), name }));
const sorted = [...clubs].sort((a, b) => (a.id < b.id ? -1 : 1));
const group = (i) => Math.floor(finnishClubs.indexOf(sorted[i].name) / 6);

test("Finnish U20 interleaves balanced league-wide and simulated group games", () => {
  const draw = finnishDraw(2026, clubs);
  assert.equal(draw.dates.length, 44);
  assert.equal(new Set(draw.dates).size, 44);
  assert.deepEqual(draw.dates, [...draw.dates].sort());
  assert.equal(draw.dates[0], "2026-09-04");
  assert.equal(draw.dates.at(-1), "2027-03-06");

  const venues = Array.from({ length: 18 }, () => Array(18).fill(0));
  let fixtures = 0;
  let groupRounds = 0;
  const groupDates = [];
  for (const [round, date] of draw.dates.entries()) {
    const pairs = draw.pairs(round);
    assert.equal(pairs.length, 9);
    assert.deepEqual(
      pairs.flat().sort((a, b) => a - b),
      sorted.map((_, i) => i),
    );
    if (pairs.every(([home, away]) => group(home) === group(away))) {
      groupRounds++;
      groupDates.push(date);
    }
    fixtures += pairs.length;
    for (const [home, away] of pairs) venues[home][away]++;
  }
  assert.equal(fixtures, 396);
  assert.ok(groupRounds >= 10);
  assert.ok(groupDates.some((date) => date < "2026-11-01"));
  assert.ok(groupDates.some((date) => date >= "2027-02-01"));
  for (const [home, visits] of venues.entries()) {
    assert.equal(
      visits.reduce((sum, games) => sum + games, 0),
      22,
    );
    for (const [away, games] of visits.entries()) {
      assert.equal(games, home === away ? 0 : group(home) === group(away) ? 2 : 1);
    }
  }
});

test("Finnish U20 draw uses stable ID order and rejects invalid inputs", () => {
  const draw = finnishDraw(2026, clubs);
  const reversed = finnishDraw(2026, [...clubs].reverse());
  assert.deepEqual(reversed.dates, draw.dates);
  for (const [round] of draw.dates.entries()) {
    assert.deepEqual(reversed.pairs(round), draw.pairs(round));
  }

  for (const round of [-1, 44, 1.5, NaN]) assert.deepEqual(draw.pairs(round), []);
  for (const season of [2025, 2026.5, 9999, NaN]) {
    assert.equal(finnishDraw(season, clubs), undefined);
  }

  const [a, b, ...rest] = clubs;
  for (const invalid of [
    clubs.slice(1),
    [{ ...a, id: b.id }, b, ...rest],
    [{ ...a, name: b.name }, b, ...rest],
    [{ ...a, name: "Unverified U20" }, b, ...rest],
    [{ ...a, id: "" }, b, ...rest],
  ]) {
    assert.equal(finnishDraw(2026, invalid), undefined);
  }
  const repeated = finnishDraw(2027, clubs);
  assert.equal(repeated.dates[0], "2027-09-04");
  assert.equal(repeated.dates.at(-1), "2028-03-06");
});
