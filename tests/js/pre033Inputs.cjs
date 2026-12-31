// Original generated line assignments from ecb7e36, before the new position
// selector. Rebuild the rest of each sheet and verify the whole setup, so a
// change to generation cannot silently turn the recording into a different game.
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const fixtures = require("../fixtures/pre033-lines.json");
module.exports = async function originalGame(seed) {
  const sim = "../../src/renderer/sim/";
  const { createLeague, defaultConfig } = await import(sim + "franchise/create.mts");
  const { setupFor } = await import(sim + "franchise/lines.mts");
  const { engineFor } = await import(sim + "engine/registry.mts");
  const saved = fixtures[seed];
  const small = seed === 12 || seed === 15;
  const l = createLeague({
    ...defaultConfig(),
    ...(small ? { clubs: 8, playoffClubs: 4, games: 28 } : {}),
    seed,
  });
  if (seed === 15) await require("./legacyAbilityInputs.cjs")(l);
  const game = l.schedule.find((g) => g.id === saved.game);
  for (const [i, id] of [game.home, game.away].entries())
    l.clubs.find((c) => c.id === id).lines = structuredClone(saved.lines[i]);
  const setup = setupFor(l, game);
  for (const [i, t] of setup.teams.entries()) {
    for (const p of t.players) delete p.alternate;
    t.lines = structuredClone(saved.lines[i]);
  }
  if (seed === 5001) setup.rules.playoff = true;
  if (seed === 100) setup.seed = 7002;
  assert.equal(
    createHash("sha256").update(JSON.stringify(setup)).digest("hex"),
    saved.hash,
    "Original match setup " + game.id,
  );
  return { setup, engine: engineFor({ id: "blue-line-live", version: saved.version }) };
};
