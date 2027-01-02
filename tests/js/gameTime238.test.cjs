const test = require("node:test");
const assert = require("node:assert/strict");
const { createLeague, defaultConfig } = require("../../src/renderer/sim/franchise/create.mts");
const { managedAdvance } = require("../../src/renderer/sim/franchise/managedAdvance.mts");
const { setupFor } = require("../../src/renderer/sim/franchise/lines.mts");
const { digest } = require("../../src/renderer/sim/engine/digest.mts");
const { route, job, reader } = require("../../candidates/draw204/transport238.mts");
const { careerRoute } = require("../../candidates/draw204/career.mjs");
const { restore } = require("../../candidates/draw204/transportCodec238.mjs");
function fixture() {
  const l = createLeague({
    ...defaultConfig(),
    clubs: 8,
    games: 28,
    playoffClubs: 4,
    seed: 9354101,
  });
  l.previewEngine = { id: route.info.id, version: route.info.version };
  return l;
}
test("a birthday during calendar advance uses the same worker inputs as individual days", async () => {
  const start = fixture();
  const g = start.schedule.find((g) => g.date === "2026-10-08");
  for (const p of Object.values(start.players))
    if (p.clubId === g.home && p.status === "club" && p.position !== "G") p.birth = "2005-10-08";
  async function run(batch) {
    let l = structuredClone(start),
      days = 0,
      packet;
    do {
      const initial = l,
        priorDays = days;
      const { runner } = careerRoute(
        () => initial,
        l.previewEngine,
        async (data) => {
          if (data.setup.matchId === g.id) packet = data.setup.lab.vector.players;
          return job(data);
        },
      );
      l = (
        await managedAdvance(
          l,
          runner,
          batch ? "week" : "day",
          () => days++,
          () => days === 2,
        )
      ).league;
      assert.ok(days > priorDays);
    } while (!batch && days < 2);
    assert.equal(l.date, "2026-10-09");
    assert.ok(packet);
    return packet;
  }
  const batch = await run(true),
    daily = await run(false);
  assert.deepEqual(batch, daily);
});
test("parallel calendar jobs seal newly available players and current legacy priors by game", async () => {
  const l = fixture(),
    g = l.schedule[0],
    raw = setupFor(l, g);
  const { synthetic } = require("../../scripts/sprintSkills238.mts");
  const ids = synthetic(raw, { seed: l.config.seed, arm: "unknown" })
    .players.map((p) => p.player)
    .filter((id) => l.players[id].position !== "G");
  const [arrival, developed] = ids;
  const initial = structuredClone(l);
  delete initial.players[arrival];
  // Synthetic fixture exercises the legacy-prior path without any external records.
  for (const roster of [initial, l]) roster.players[developed].real = true;
  const { runner, save } = careerRoute(() => initial, l.previewEngine);
  const cases = [63, 87].map(async (value) => {
    const current = structuredClone(l),
      s = structuredClone(raw);
    current.players[developed].ratings.shooting = value;
    const task = runner.resultForLeague(current, s);
    current.players[developed].ratings.shooting = 42;
    const r = await task;
    assert.equal("lab" in s, false);
    // The UI defers sealing until after the entire calendar batch.
    current.season++;
    await assert.rejects(save({ ...current, id: "other" }, g, s, r), /different career/);
    const file = await restore(JSON.parse(JSON.stringify(await save(current, g, s, r))));
    assert.equal(file.season, l.season);
    assert.equal(file.key, l.id + "/" + g.id);
    const skills = (id) => file.setup.lab.vector.players.find((p) => p.player === id).skills;
    assert.equal(skills(arrival)["skater.wristAccuracy"].kind, "fictional-prior");
    assert.equal(skills(developed)["skater.wristAccuracy"].value, value);
    assert.equal(skills(developed)["skater.wristAccuracy"].kind, "legacy-prior");
    assert.equal(file.digest, digest(r));
    const verified = await reader(file);
    assert.equal(digest(await verified.result(file.setup, file.log)), file.digest);
  });
  await Promise.all(cases);
  await assert.rejects(
    runner.resultForLeague({ ...l, id: l.id + "-other" }, raw),
    /different career/,
  );
});
