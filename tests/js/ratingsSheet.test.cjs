const test = require("node:test");
const assert = require("node:assert/strict");
const { template, parseRatings } = require("../../src/renderer/models/ratingsSheet.mts");
const roster = [1, 2].map((offset) => ({
  offset,
  playerId: 12,
  name: "=Test, É",
  position: "C",
  bio: { attributes: { Speed: 80, Overall: 84 } },
}));
const csv = template("a", roster, "Speed");
const read = (input) => parseRatings(input, "a", roster, "Speed");
test("ratings accept reordered tab cells and preserve distinct records", () => {
  const [h, a, b] = csv.split("\r\n");
  assert.match(a, /Player =Test  É/);
  assert.deepEqual(
    [...read([h, b, a.replace(/80$/, "96")].join("\n").replaceAll(",", "\t"))],
    [
      [2, 80],
      [1, 96],
    ],
  );
  assert.deepEqual(
    [...read("\uFEFF" + csv + "\r\n")],
    [
      [1, 80],
      [2, 80],
    ],
  );
});
test("reject stale, incomplete, duplicate or altered identity rows", () => {
  for (const text of [
    csv.replace("save-a", "save-b"),
    csv.replace("id-1", "id-2"),
    csv.split("\r\n").slice(0, 2).join("\n"),
    csv.replace("Speed", "Overall"),
    csv.replace(",80,", ",81,"),
    csv.replace("12", "14"),
    csv.replace("Player =", "Player +"),
  ])
    assert.throws(() => read(text));
});
test("reject invalid ratings, goalies, overall and oversized selections", () => {
  for (const value of ["0", "100", "1.5", "=22", "1e1", "", "-1"])
    assert.throws(() => read(csv.replace(/80$/, value)));
  assert.throws(() => template("a", roster, "Overall"));
  assert.throws(() =>
    template("a", [{ ...roster[0], position: "G" }], "Speed"),
  );
  const many = Array.from({ length: 51 }, (_, offset) => ({
    ...roster[0],
    offset,
  }));
  assert.throws(() =>
    parseRatings(template("a", many, "Speed"), "a", many, "Speed"),
  );
});
