const test = require("node:test");
const assert = require("node:assert/strict");
const folder = "../../src/renderer/sim/franchise/";
const load = async () =>
  Object.assign(
    {},
    ...(await Promise.all(
      ["create", "importer", "scouting", "size", "storage"].map(
        (name) => import(folder + name + ".mts"),
      ),
    )),
  );
const configFor = (x) => ({ ...x.defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 42 });

test("reading sizes preserves the whole league and its random sequence", async () => {
  const x = await load();
  const config = configFor(x);
  const l = x.createLeague(config);
  const before = structuredClone(l);
  const sizes = (league) => Object.values(league.players).map((p) => x.sizeOf(league, p));
  const actual = sizes(l);
  assert.deepEqual(l, before);
  assert.equal(l.rng, before.rng);
  const same = x.createLeague(config);
  assert.deepEqual(same, before);
  assert.deepEqual(sizes(same), actual);
  const p = Object.values(l.players)[0];
  assert.deepEqual(x.sizeOf(l, { ...p, ratings: {}, potential: 99 }), x.sizeOf(l, p));
});

test("generated sizes follow the positional measurements and stay within limits", async () => {
  const x = await load();
  const l = x.createLeague(configFor(x));
  const positions = {
    C: [73.1, 2, 197, 14],
    LW: [73, 2.2, 199, 17],
    RW: [72.8, 2.4, 197, 17],
    LD: [74, 2.2, 204, 16],
    RD: [74, 2.2, 204, 16],
    G: [74.9, 1.8, 201, 17],
  };
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  for (const [
    position,
    [expectedHeight, expectedHeightSd, expectedWeight, expectedWeightSd],
  ] of Object.entries(positions)) {
    const players = Array.from({ length: 2500 }, () => x.makePlayer(l, position, 70, 25, l.date));
    const sizes = players.map((p) => x.sizeOf(l, p));
    for (const { height, weight } of sizes) {
      assert.ok(Number.isInteger(height) && height >= 67 && height <= 80);
      assert.ok(Number.isInteger(weight) && weight >= 155 && weight <= 260);
    }
    const heightMean = mean(sizes.map((s) => s.height));
    const weightMean = mean(sizes.map((s) => s.weight));
    const heightSd = Math.sqrt(mean(sizes.map((s) => (s.height - heightMean) ** 2)));
    const weightSd = Math.sqrt(mean(sizes.map((s) => (s.weight - weightMean) ** 2)));
    const cov = mean(sizes.map((s) => (s.height - heightMean) * (s.weight - weightMean)));
    assert.ok(Math.abs(heightMean - expectedHeight) < 0.2, `${position} mean height ${heightMean}`);
    assert.ok(Math.abs(weightMean - expectedWeight) < 1.2, `${position} mean weight ${weightMean}`);
    assert.ok(Math.abs(heightSd - expectedHeightSd) < 0.2, `${position} height spread ${heightSd}`);
    assert.ok(Math.abs(weightSd - expectedWeightSd) < 1.2, `${position} weight spread ${weightSd}`);
    assert.ok(Math.abs(cov / (heightSd * weightSd) - (position === "G" ? 0.6 : 0.73)) < 0.06);
  }
});

test("stored measurements take precedence over the NHL snapshot and generated values", async () => {
  const x = await load();
  const l = x.createLeague(configFor(x));
  const p = Object.values(l.players).find((p) => p.status === "club");
  const connor = { ...p, name: "Cónnor McDavid", birth: "1997-01-13" };
  l.source.kind = "import";
  assert.deepEqual(x.sizeOf(l, connor), { height: 74, weight: 190, estimated: false });
  assert.deepEqual(x.sizeOf(l, { ...connor, height: 71 }), {
    height: 71,
    weight: 190,
    estimated: false,
  });
  assert.deepEqual(x.sizeOf(l, { ...connor, height: 71, weight: 195 }), {
    height: 71,
    weight: 195,
    estimated: false,
  });
  const generated = x.sizeOf(l, p);
  assert.ok(generated.estimated);
  assert.deepEqual(x.sizeOf(l, { ...p, height: 60 }), { ...generated, height: 60 });
  assert.deepEqual(x.sizeOf(l, { ...p, weight: 330 }), { ...generated, weight: 330 });
  assert.equal(x.sizeOf(l, { ...connor, birth: "1997-01-14" }).estimated, true);
});

test("later in-career draftees are invented even if a roster imports rights for the same year", async () => {
  const x = await load();
  const config = configFor(x);
  const l = x.createLeague(config);
  assert.equal(x.sizeOf(l, Object.values(l.players)[0]).estimated, false);
  const file = x.rosterFileFrom(l);
  file.players = [
    {
      name: "Imported Prospect",
      position: "C",
      overall: 75,
      club: file.clubs[0].id,
      rights: { year: config.startYear + 2, round: 1, overall: 1 },
    },
  ];
  const custom = x.leagueFromFile(
    config,
    x.readRosterFile(JSON.stringify(file), "roster.json"),
    file.clubs[0].short,
  );
  const imported = Object.values(custom.players).find((p) => p.name === "Imported Prospect");
  assert.equal(imported.status, "rights");
  assert.equal(x.sizeOf(custom, imported).estimated, true);
  const pool = Object.values(custom.players).find((p) => p.status === "pool");
  assert.equal(x.sizeOf(custom, pool).estimated, false);
  custom.season++;
  imported.growth.push({ season: custom.season, overall: 75 });
  x.openDraft(custom);
  const drafted = x.runDraft(custom, true);
  const picked = Object.values(drafted.players).find((p) =>
    drafted.draft.made.some((m) => m.playerId === p.id && m.clubId !== drafted.user),
  );
  assert.equal(picked.drafted.year, imported.drafted.year);
  assert.equal(x.sizeOf(drafted, picked).estimated, false);
  drafted.draft = null;
  drafted.phase = "Free agency";
  assert.equal(x.sizeOf(drafted, picked).estimated, false);
  drafted.season++;
  drafted.phase = "Training camp";
  picked.growth.push({ season: picked.drafted.year, overall: 75 });
  assert.equal(x.sizeOf(drafted, picked).estimated, false);
  assert.equal(x.sizeOf(drafted, drafted.players[imported.id]).estimated, true);
});

test("CSV accepts numeric inches and feet forms, and reports bad measurements by player", async () => {
  const x = await load();
  assert.ok(x.csvColumns.includes("height") && x.csvColumns.includes("weight"));
  const values = ["73", `6'1"`, "6'1", "6-1", "6′1″", `"6'1"""`];
  const csv =
    "name,club,position,overall,height,weight\n" +
    values.map((height, i) => `Good ${i},Club ${i},C,75,${height},195`).join("\n") +
    "\nBad height,Club 6,C,75,6-12,195\nBad weight,Club 7,C,75,73,331\n";
  const { file, errors } = x.readRosterFile(csv, "roster.csv");
  assert.deepEqual(
    file.players.slice(0, 6).map((p) => [p.height, p.weight]),
    Array(6).fill([73, 195]),
  );
  assert.deepEqual(errors, [
    "Bad height: height must be from 60 to 84.",
    "Bad weight: weight must be from 120 to 330.",
  ]);
  file.players[0].height = 85;
  file.players[0].weight = "195";
  assert.deepEqual(x.readRosterFile(JSON.stringify(file), "roster.json").errors, [
    "Good 0: height must be from 60 to 84.",
    "Good 0: weight must be from 120 to 330.",
  ]);
});

test("roster exports keep known measurements and omit made-up values for potentially real players", async () => {
  const x = await load();
  const config = configFor(x);
  const l = x.createLeague(config);
  const [known, partial, unknown] = Object.values(l.players).filter((p) => p.status === "club");
  Object.assign(known, { name: "Connor McDavid", birth: "1997-01-13" });
  Object.assign(partial, { name: "Partial Measurement", weight: 212 });
  Object.assign(unknown, { name: "Unknown Measurements" });
  const original = x.rosterFileFrom(l);
  const invented = original.players.find((p) => p.name === unknown.name);
  assert.ok(invented.height && invented.weight);
  l.source.kind = "import";
  const file = x.readRosterFile(JSON.stringify(x.rosterFileFrom(l)), "roster.json");
  const restored = x.leagueFromFile(config, file, l.clubs[0].short);
  const find = (player) => Object.values(restored.players).find((p) => p.name === player.name);
  assert.deepEqual([find(known).height, find(known).weight], [74, 190]);
  assert.deepEqual([find(partial).height, find(partial).weight], [undefined, 212]);
  assert.deepEqual([find(unknown).height, find(unknown).weight], [undefined, undefined]);
});

test("career storage accepts omitted measurements and integer limits", async () => {
  const x = await load();
  const l = x.createLeague(configFor(x));
  const p = Object.values(l.players)[0];
  assert.deepEqual(x.checkLeague(structuredClone(l)), l);
  for (const [key, limit, max, bad] of [
    ["height", 60, 84, [59, 85, 73.5, "73", null]],
    ["weight", 120, 330, [119, 331, 195.5, "195", null]],
  ]) {
    for (const value of [limit, max]) {
      p[key] = value;
      assert.equal(x.checkLeague(structuredClone(l)).players[p.id][key], value);
    }
    for (const value of bad) {
      p[key] = value;
      assert.throws(() => x.checkLeague(structuredClone(l)), /not a usable Project Chayka career/);
    }
    delete p[key];
  }
});

test("size text shows feet and inches, pounds, rounded metric and estimates", async () => {
  const { sizeText } = await load();
  const size = { height: 73, weight: 195, estimated: false };
  assert.equal(sizeText(size), "6′1″, 195 lb");
  assert.equal(sizeText(size, true), "6′1″ (185 cm), 195 lb (88 kg)");
  const estimated = { height: 71, weight: 196, estimated: true };
  assert.equal(sizeText(estimated), "5′11″, 196 lb, estimated");
  assert.equal(sizeText(estimated, true), "5′11″ (180 cm), 196 lb (89 kg), estimated");
});
