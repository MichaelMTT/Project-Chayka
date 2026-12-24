const test = require("node:test");
const assert = require("node:assert/strict");

test("skater groups use observed ratings once and preserve new attributes", async () => {
  const { groups } = await import("../../src/renderer/models/cardModel.mts");
  const { axes, other } = groups(
    {
      Acceleration: 89,
      Speed: 90,
      "Wrist shot accuracy": 75,
      Passing: 85,
      Discipline: 64,
      Faceoffs: 55,
      Strength: 91,
      Extra: 71,
    },
    false,
  );
  assert.deepEqual(
    axes.map((g) => g.average),
    [90, 75, 85, 64, 55, 91],
  );
  assert.deepEqual(other.rows, [{ name: "Extra", value: 71 }]);
  assert.equal(axes.flatMap((g) => g.rows).length, 7);
});
test("goalie skills use independent categories and leave missing samples blank", async () => {
  const { groups } = await import("../../src/renderer/models/cardModel.mts");
  const { axes, other } = groups(
    {
      "Glove high": 85,
      "Glove low": 87,
      Recovery: 82,
      Vision: 70,
      "Rebound control": 99,
      Passing: NaN,
      Endurance: 102,
    },
    true,
  );
  assert.deepEqual(
    axes.map((g) => g.average),
    [86, 82, 70, 99, null, null],
  );
  assert.equal(other.rows.length, 0);
  assert.ok(groups({}, false).axes.every((g) => g.average === null));
});
test("rating ramp moves from red to yellow to green with no invalid channels", async () => {
  const { ratingColor } = await import("../../src/renderer/models/cardModel.mts");
  assert.equal(ratingColor(60), "rgb(255,109,113)");
  assert.equal(ratingColor(78), "rgb(251,213,89)");
  assert.equal(ratingColor(99), "rgb(38,219,167)");
  for (let n = 0; n <= 99; n++)
    assert.ok(
      ratingColor(n)
        .match(/\d+/g)
        .every((c) => Number(c) <= 255),
    );
});
test("jersey lettering keeps punctuation and particles, palettes use the displayed team", async () => {
  const { surname, sweater } = await import("../../src/renderer/models/cardModel.mts");
  assert.equal(surname("Ryan O'Reilly"), "O'REILLY");
  assert.equal(surname("Alex DeBrincat Jr."), "DEBRINCAT");
  assert.equal(surname("James van Riemsdyk"), "VAN RIEMSDYK");
  assert.equal(surname("Jean-Luc St. Louis"), "ST. LOUIS");
  assert.notEqual(
    sweater("Anaheim Ducks").base,
    sweater("St. Louis Blues").base,
  );
  assert.deepEqual(sweater("toString"), sweater("Unknown"));
});

test("radar floor does not change raw attribute values", async () => {
  const { radarRadius } = await import("../../src/renderer/models/cardModel.mts");
  assert.deepEqual([20, 50, 74.5, 99, 110].map(radarRadius), [0, 0, 0.5, 1, 1]);
});
test("stored potential precision stays distinct from age inference", async () => {
  const { accuracy, savedDetails } = await import("../../src/renderer/models/cardModel.mts");
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5].map((v) => accuracy(v, 26).stored),
    ["High", "Medium", "Medium", "Medium", "Low", "Low"],
  );
  assert.deepEqual(accuracy(4, 27), { stored: "Low", estimatedExact: true });
  assert.equal(accuracy(undefined, 32), null);
  assert.equal(accuracy(6, 20), null);
  assert.equal(savedDetails({}).precision, undefined);
  assert.equal(savedDetails({ precision: { value: 3 } }).precision, 3);
});
test("season filters preserve zero game type and restrict logs to verified NHL club games", async () => {
  const { filterStats, clubGames } = await import("../../src/renderer/models/cardModel.mts");
  const line = { year: 2026, game_type: 0, league: 0, team: 0 };
  const rows = [line, { ...line, year: 2025 }, { ...line, game_type: 9 }];
  assert.deepEqual(filterStats(rows, "2026", "0"), [line]);
  assert.equal(filterStats(rows, "", "").length, 3);
  const g = {
    day: "2026-10-01",
    teams: [0, 2],
    result: { home: 3, away: 2 },
    preseason: false,
  };
  const d = {
    overview: {
      year: 2026,
      simulationDate: "2026-11-01",
      season: {
        games: [
          g,
          { ...g, result: null },
          { ...g, day: "2027-01-01" },
          { ...g, preseason: true },
          { ...g, teams: [1, 2] },
        ],
      },
    },
  };
  assert.deepEqual(
    clubGames(d, [line, { ...line, team: 2 }]).filter((x) =>
      x.teams.includes(0),
    ),
    [g],
  );
  for (const bad of [
    { year: 2025 },
    { league: 1 },
    { game_type: 4 },
    { team: 4 },
  ])
    assert.deepEqual(clubGames(d, [{ ...line, ...bad }]), []);
});
test("all mapped nationalities resolve to local SVGs", async () => {
  const { countries } = await import("../../src/renderer/models/cardModel.mts");
  for (const code of Object.values(countries))
    assert.ok(
      require("fs").existsSync(
        require("path").join(__dirname, "../../src/renderer/assets/flags", code + ".svg"),
      ),
    );
});
