const test = require("node:test");
const assert = require("node:assert/strict");

test("skater groups use observed ratings once and preserve new attributes", async () => {
  const { groups } = await import("./cardModel.mts");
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
  const { groups } = await import("./cardModel.mts");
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
  const { ratingColor } = await import("./cardModel.mts");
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
  const { surname, sweater } = await import("./cardModel.mts");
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
