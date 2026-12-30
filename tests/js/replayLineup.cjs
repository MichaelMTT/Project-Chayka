// These exact-tick regressions share the original league 100 opening lineup.
// Keep it stable when franchise generation changes. Never mutate the saved fixture.
const { setup } = require("../fixtures/engine/blue-line-live-0.29.0-receiver.json");
module.exports = function replayLineup(seed = setup.seed) {
  const input = structuredClone(setup);
  input.seed = seed;
  for (const team of input.teams) team.adapts = false;
  return input;
};
