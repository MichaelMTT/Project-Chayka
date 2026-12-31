const test = require("node:test");
const assert = require("node:assert/strict");
const sim = "../../src/renderer/sim/";
const fixture = () => {
  const { setup } = structuredClone(
    require("../fixtures/engine/blue-line-live-0.29.0-receiver.json"),
  );
  for (const sheet of setup.teams) sheet.adapts = false;
  const log = ["home", "away"].map((side) => ({
    at: 90,
    side,
    command: { type: "tactics", tactics: { forecheck: "1-1-3" } },
  }));
  return { setup, log };
};
test("postgame pressure uses the accepted order, game roster and score at the assignment on reopen", async () => {
  const { setup, log } = fixture();
  const { pressureNote } = await import(sim + "franchise/pressureNote.mts");
  const { engineFor } = await import(sim + "engine/registry.mts");
  const { archive, verify } = await import(sim + "franchise/replay.mts");
  // Compare the recorded trajectory before 0.33 changed zone entry decisions.
  const r = await engineFor({ id: "blue-line-live", version: "0.32.0" }).result(setup, log);
  const saved = JSON.parse(
    JSON.stringify(
      archive(
        { id: "test", season: 2026 },
        { id: setup.matchId, date: "2026-01-01" },
        setup,
        log,
        r,
      ),
    ),
  );
  const e = await verify(saved, engineFor),
    session = await e.open(saved.setup, saved.log);
  await session.advance(Infinity);
  const report = session.report();
  session.close();
  const before = JSON.stringify(report.pressureTrace);
  const text = pressureNote(saved.setup, report, "away");
  assert.equal(text, pressureNote(setup, r, "away"));
  assert.match(text, /Down 2-4 with 10:04 left in the third/);
  assert.ok(text.includes(setup.teams[1].players.find((p) => p.id === "p876").name));
  assert.ok(text.includes(setup.teams[0].players.find((p) => p.id === "p702").name));
  assert.match(text, /second checker.*five on five.*1-1-3/);
  assert.notEqual(setup.teams[1].tactics.forecheck, "1-1-3");
  assert.equal(pressureNote(setup, report, "home"), null);
  assert.equal(JSON.stringify(report.pressureTrace), before);
  const a = report.pressureTrace.assignments[0];
  a.requested = "2-3";
  assert.match(pressureNote(setup, report, "away"), /requested 2-3.*using 1-1-3/);
  a.checker = "unknown";
  assert.equal(pressureNote(setup, report, "away"), null);
});
test("no late pressure claim without a matching trace or on frozen 0.31 playback", async () => {
  const { setup, log } = fixture();
  const { pressureNote } = await import(sim + "franchise/pressureNote.mts");
  const { engineFor } = await import(sim + "engine/registry.mts");
  const e = engineFor({ id: "blue-line-live", version: "0.31.0" });
  const session = await e.open(setup, log);
  await session.advance(Infinity);
  const old = session.report();
  session.close();
  assert.equal("pressureTrace" in old, false);
  for (const r of [
    null,
    old,
    { ...old, pressureTrace: { version: 1, assignments: [] } },
    { ...old, pressureTrace: { version: 2 } },
  ])
    assert.equal(pressureNote(setup, r, "away"), null);
});
