const test = require("node:test");
const assert = require("node:assert/strict");
const load = async () => {
  const { readRosterFile, rosterFileFrom, leagueFromFile } =
    await import("../../src/renderer/sim/franchise/importer.mts");
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const league = createLeague({ ...defaultConfig(), seed: 100 });
  const file = rosterFileFrom(league);
  const read = (data) => readRosterFile(JSON.stringify(data), "test.json");
  const start = (checked) => leagueFromFile(league.config, checked, checked.file.clubs[0].short);
  return { file, read, start, rosterFileFrom };
};
const a = (key, tier = 1) => ({ key, tier });
test("#160 keep eligible abilities and use the best valid tier regardless of order", async () => {
  const { file, read, start, rosterFileFrom } = await load();
  const valid = read(file);
  assert.deepEqual(valid.errors, []);
  assert.deepEqual(
    valid.file.players.map((p) => p.abilities),
    file.players.map((p) => p.abilities),
  );
  const seeded = start(valid);
  for (const p of file.players)
    if (p.position === "C")
      p.abilities = [a("burst", 3), a("burst"), a("reflex", 3), a("draws", 2)];
  const checked = read(file);
  assert.deepEqual(checked.errors, []);
  const n = start(checked);
  assert.equal(n.rng, seeded.rng);
  const { setupFor } = await import("../../src/renderer/sim/franchise/lines.mts");
  const { LiveMatch } = await import("../../src/renderer/engine/live.mts");
  const s = setupFor(n, n.schedule[0]);
  const p = new LiveMatch(s, false).teams[0].ice.find((p) => p.sheet.position === "C");
  assert.equal(p.id, "p107");
  assert.deepEqual(p.sheet.abilities, [a("burst", 3), a("draws", 2)]);
  assert.deepEqual([p.a("burst"), p.a("reflex"), p.a("draws")], [11, 0, 7]);
  assert.deepEqual(n.players[p.id].ratings, seeded.players[p.id].ratings);
  const again = read(rosterFileFrom(n));
  assert.deepEqual(again.errors, []);
  assert.ok(
    again.file.players.filter((p) => p.position === "C").every((p) => p.abilities.length === 2),
  );
});
test("#160 report corrected rows and preserve omitted and explicitly empty lists", async () => {
  const { file, read } = await load();
  const cases = [
    [
      "C",
      [
        null,
        a("__proto__"),
        a("constructor"),
        a("burst", 0),
        a("burst", 4),
        a("hands", "2"),
        a("draws"),
        a("tape"),
        a("burst"),
        a("stick"),
        a("draws", 3),
      ],
      [a("draws", 3), a("tape"), a("burst"), a("stick")],
    ],
    ["LW", [a("draws"), a("net", 3), a("power"), a("cross")], [a("net", 3), a("power")]],
    ["RD", [a("net"), a("power"), a("block")], [a("block")]],
    [
      "G",
      [a("stick"), a("reflex"), a("smother"), a("cross", 3)],
      [a("reflex"), a("smother"), a("cross", 3)],
    ],
    ["C", [a("reflex")], []],
    ["C", "invalid", []],
    ["C", [], []],
    ["C", undefined, undefined],
    ["C", [a("hands"), a("hands")], [a("hands")]],
  ];
  for (const [i, [position, abilities]] of cases.entries())
    Object.assign(file.players[i], { position, abilities, overall: 75 });
  for (const version of [1, 2]) {
    const r = read({ ...file, version });
    assert.deepEqual(r.errors, []);
    for (const [i, [, , expected]] of cases.entries())
      assert.deepEqual(r.file.players[i].abilities, expected);
    const notes = r.notes.filter((n) => /abilit|duplicates/i.test(n));
    assert.equal(notes.length, 7);
    assert.match(notes[0], /Row 1, .*6 invalid.*1 duplicate/i);
    assert.match(notes[1], /Row 2, .*2 unavailable for LW/);
    assert.match(notes[5], /Row 6, .*list/i);
  }
});
test("#160 every position keeps its full eligible set through a roster and career round trip", async () => {
  const { file, read, start, rosterFileFrom } = await load();
  const { abilities, abilityKeys } = await import("../../src/renderer/sim/franchise/abilities.mts");
  const { group } = await import("../../src/renderer/sim/franchise/core.mts");
  const { checkLeague } = await import("../../src/renderer/sim/franchise/storage.mts");
  const expected = (position) =>
    abilityKeys.filter((k) => abilities[k].who.includes(group(position))).map((k) => a(k, 2));
  const positions = ["C", "LW", "RW", "LD", "RD", "G"];
  for (const position of positions) {
    const p = file.players.find((p) => p.position === position);
    p.name = "Ability Test " + position;
    p.abilities = abilityKeys.map((k) => a(k, 2));
  }
  const checked = read(file);
  assert.deepEqual(checked.errors, []);
  const league = start(checked),
    saved = checkLeague(JSON.parse(JSON.stringify(league)));
  assert.equal(saved.rng, league.rng);
  const exported = read(rosterFileFrom(saved));
  assert.deepEqual(exported.errors, []);
  for (const position of positions) {
    const name = "Ability Test " + position;
    for (const players of [
      checked.file.players,
      Object.values(saved.players),
      exported.file.players,
    ])
      assert.deepEqual(players.find((p) => p.name === name).abilities, expected(position));
  }
  assert.equal(expected("C").length, 13);
  assert.equal(expected("G").length, 3);
});
test("#160 generated and earned abilities can exceed three without repeating a key", async () => {
  const { createLeague, defaultConfig } =
    await import("../../src/renderer/sim/franchise/create.mts");
  const { reviewAbilities, starting, abilities } =
    await import("../../src/renderer/sim/franchise/abilities.mts");
  const { group } = await import("../../src/renderer/sim/franchise/core.mts");
  const league = createLeague({ ...defaultConfig(), seed: 100 });
  const all = Object.values(league.players).filter((p) => p.status === "club");
  const many = all.filter((p) => p.abilities.length > 3);
  assert.ok(many.length > 0 && many.length < all.length / 10);
  for (const p of many) assert.deepEqual(starting(p), p.abilities);
  const three = all.filter((p) => p.abilities.length === 3);
  for (let i = 0; i < 5; i++) reviewAbilities(league);
  assert.ok(three.some((p) => p.abilities.length > 3));
  for (const p of all) {
    assert.equal(new Set(p.abilities.map((a) => a.key)).size, p.abilities.length);
    assert.ok(p.abilities.every((a) => abilities[a.key].who.includes(group(p.position))));
  }
});
test("#160 CSV omits ability selections and uses the usual generator", async () => {
  const { readRosterFile } = await import("../../src/renderer/sim/franchise/importer.mts");
  const rows = ["Oak", "Elm", "Ash", "Fir", "Pine", "Cedar", "Birch", "Maple"].map(
    (c) => "Player " + c + "," + c + " Club,C,82",
  );
  const r = readRosterFile(["name,club,position,overall", ...rows].join("\n"), "clubs.csv");
  assert.deepEqual(r.errors, []);
  assert.ok(r.file.players.every((p) => p.abilities === undefined));
});
