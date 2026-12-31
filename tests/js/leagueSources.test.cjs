const test = require("node:test");
const assert = require("node:assert/strict");
const read = (name) => import("../../src/renderer/sim/franchise/" + name + ".mts");

test("regular identities reject invented clubs, tournaments and ambiguous aliases", async () => {
  const { verifiedLeagues, verifiedName, markKey, clubNames } = await read("realLeagues");
  assert.equal(markKey("SHL"), "ELITSERIEN");
  assert.equal(verifiedName("PWHL", "PWHL Las Vegas"), "Vegas Vanguards");
  assert.equal(verifiedName("NCAA", "Brown"), "Brown");
  assert.equal(verifiedName("National League", "Kloten Flyers"), "EHC Kloten");
  assert.equal(verifiedName("SHL", "Invented"), undefined);
  assert.equal(verifiedName("Spengler Cup", "HC Davos"), undefined);
  assert.equal(clubNames("ECHL").length, 30);
  const source = [
    {
      name: "PWHL",
      clubs: ["PWHL Hamilton", "Hamilton Havoc", "Boston Fleet", "Minnesota Frost", "Invented"].map(
        (name) => ({ name }),
      ),
    },
  ];
  assert.deepEqual(verifiedLeagues(source), []);
  const complete = { name: "PWHL", clubs: clubNames("PWHL").map((name) => ({ name })) };
  assert.equal(verifiedLeagues([complete])[0].clubs.length, 12);
  complete.clubs.push({ name: "PWHL Hamilton" });
  assert.deepEqual(verifiedLeagues([complete]), []);
  assert.equal(verifiedName("PWHL", "Hamilton Hammers"), undefined);
  const { affiliateName } = await read("affiliateClubs");
  assert.equal(affiliateName({}, { city: "New York", nickname: "Islanders" }), "Hamilton Hammers");
  assert.equal(source[0].clubs.length, 5);
});
test("real starts have no generated table or prospect placement, legacy paths stay active", async () => {
  const { competitions } = await read("world");
  const { numbersOf } = await read("prospectNumbers");
  const { offerAbroad } = await read("abroad");
  const p = { id: "p", nation: "CAN" };
  const old = { players: { p } },
    real = { ...old, realCompetitions: true };
  assert.equal(competitions(old).length, 4);
  assert.deepEqual(competitions(real), []);
  assert.equal(numbersOf(real, p).team, "");
  assert.ok(numbersOf(old, p).team);
  assert.equal(offerAbroad(real, p), undefined);
});
test("prospects and held rights keep the same growth without generated games", async () => {
  const { createLeague, defaultConfig } = await read("create");
  const { develop } = await read("growth");
  const { playWorld } = await read("world");
  const original = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 201 });
  const ids = Object.values(original.players)
    .filter((p) => p.status === "pool")
    .map((p) => p.id);
  assert.ok(ids.length > 1);
  const held = ids[0];
  Object.assign(original.players[held], { status: "rights", clubId: original.user });
  original.date = "2026-12-01";
  const real = { ...structuredClone(original), realCompetitions: true };
  const before = structuredClone(real.players);
  for (const l of [original, real]) {
    playWorld(l);
    develop(l, 3);
  }
  assert.ok(Object.keys(original.world.stats).length);
  assert.deepEqual(real.world.stats, {});
  assert.equal(real.players[held].clubId, real.user);
  assert.equal(real.players[held].status, "rights");
  for (const id of ids) assert.deepEqual(real.players[id].ratings, original.players[id].ratings);
  assert.ok(
    ids.some(
      (id) => JSON.stringify(real.players[id].ratings) !== JSON.stringify(before[id].ratings),
    ),
  );
});
test("offline directories retain real references and distinguish roster evidence", async () => {
  const { directory, roster } = await import("../../scripts/league-directory.mjs");
  const { extract } = await import("../../scripts/league-probe.mjs");
  const page = extract(
    '<a href="/en/teams/hamilton-havoc">Hamilton</a><a href="/en/teams/fake">Fake</a>',
    "https://www.thepwhl.com/en/",
  );
  assert.deepEqual(
    directory({ pwhl: page }).pwhl.map((c) => c.name),
    ["Hamilton Havoc"],
  );
  const rows = roster("mestis", { rows: ["5 Doe, Jane * P 1.2.2001 181 82", "Bad"] });
  assert.equal(rows[0].birthDate, "2001-02-01");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].rights, undefined);
  const { validateTeams } = await import("../../scripts/league-nhl.mjs");
  assert.throws(() => validateTeams(Array(32).fill({ teamAbbrev: { default: "ANA" } })));
});
