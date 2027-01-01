const test = require("node:test");
const assert = require("node:assert/strict");
const { externalFit, viewerFit } = require("../../scripts/roleFitPilot.mjs");
const { contextualChoice } = require("../../scripts/contextFitPilot.mjs");

const asOf = "2027-01-01";
const observation = (skill, low, high = low) => ({ skill, low, high, date: asOf, visible: true });
const profile = (id, position, skills, source = "line", spread = 0) =>
  Object.freeze({
    id,
    position,
    source,
    observations: Object.freeze(
      Object.entries(skills).map(([skill, value]) =>
        Object.freeze(observation(skill, value - spread, value + spread)),
      ),
    ),
  });

const sniperSkills = {
  shooting: 98,
  passing: 55,
  puck: 80,
  defence: 70,
  skating: 90,
  physical: 55,
};
const creatorSkills = {
  shooting: 55,
  passing: 98,
  puck: 80,
  defence: 70,
  skating: 90,
  physical: 55,
};
const checkerSkills = {
  shooting: 55,
  passing: 65,
  puck: 69,
  defence: 98,
  skating: 84,
  physical: 98,
};
const centreSkills = {
  shooting: 75,
  passing: 89,
  puck: 79,
  defence: 91,
  skating: 89,
  physical: 57,
};
const read = ({ position, observations }) => viewerFit(position, observations, asOf);

test("contrasting and equal-offense skaters separate role types from category grades", () => {
  const sniper = read(profile("finish", "LW", sniperSkills));
  const creator = read(profile("create", "RW", creatorSkills));
  const centre = read(profile("match", "C", { ...centreSkills, faceoffs: 96 }));
  const shutdown = read(profile("protect", "RD", checkerSkills));
  assert.deepEqual(
    [sniper, creator, centre, shutdown].map((p) => p.roles[0].name),
    ["Sniper", "Playmaker", "Two-way", "Shutdown"],
  );
  assert.deepEqual(sniper.categories.Offense, creator.categories.Offense);
  assert.ok(shutdown.categories.Defense.low > centre.categories.Defense.high);
  assert.deepEqual(centre.categories, read(profile("match", "C", centreSkills)).categories);
  assert.equal(
    read(profile("match", "C", centreSkills)).roles.find((r) => r.name === "Two-way").fit,
    null,
  );
});

test("strong and weak goalie observations distinguish grade ranges without adding skater roles", () => {
  const readGoalie = (id, low, high) =>
    externalFit(
      {
        id,
        position: "G",
        observations: [observation("goaltending", low, high), observation("skating", 99)],
      },
      asOf,
    );
  const starter = readGoalie("starter", 90, 95);
  const reserve = readGoalie("reserve", 78, 84);
  const uncertain = readGoalie("unsettled", 81, 97);
  assert.ok(starter.roles[0].fit.low > reserve.roles[0].fit.high);
  assert.ok(uncertain.roles[0].fit.high > starter.roles[0].fit.low);
  assert.ok(uncertain.roles[0].fit.low < reserve.roles[0].fit.high);
  for (const goalie of [starter, reserve, uncertain]) {
    assert.deepEqual(goalie.roles, [{ name: "Goalie", fit: goalie.categories.Defense }]);
    assert.equal(goalie.categories.Offense, null);
    assert.equal(goalie.categories.Physicals, null);
    assert.equal(goalie.categories.Intangibles, null);
  }
});

test("linemate and matchup can change first choice while candidate skills stay fixed", () => {
  const candidates = Object.freeze([
    profile("sniper", "LW", sniperSkills),
    profile("creator", "LW", creatorSkills, "trade"),
    profile("checker", "LW", checkerSkills, "freeAgent"),
  ]);
  const evaluator = (teammate, opponent, deployment = "EV", options = candidates) =>
    contextualChoice({ slot: "LW", deployment, asOf, teammate, opponent, candidates: options });
  const setupMate = profile("mate", "RW", { ...creatorSkills, defence: 90 });
  const finishMate = profile("mate", "RW", { ...sniperSkills, defence: 90 });
  const weak = profile("opp", "LD", { shooting: 52, passing: 55, puck: 56 });
  const dangerous = profile("opp", "LD", { shooting: 98, passing: 96, puck: 97 });
  const ambiguous = profile("opp", "LD", { shooting: 89, passing: 88, puck: 89 }, "line", 7);
  const before = candidates.map(read);
  assert.equal(evaluator(setupMate, weak).choice, "sniper");
  assert.equal(evaluator(finishMate, weak).choice, "creator");
  assert.equal(evaluator(setupMate, dangerous).choice, "checker");
  assert.equal(evaluator(setupMate, dangerous, "PP").choice, "sniper");
  assert.equal(evaluator(setupMate, ambiguous).choice, null);
  const wide = profile(
    "uncertain",
    "LW",
    { ...sniperSkills, shooting: 87, skating: 88 },
    "trade",
    11,
  );
  const result = evaluator(setupMate, weak, "EV", [...candidates, wide]);
  assert.equal(result.options[0].id, "sniper");
  assert.ok(
    result.options.find(({ id }) => id === "uncertain").fit.high >= result.options[0].fit.low,
  );
  assert.equal(result.choice, null);
  assert.deepEqual(candidates.map(read), before);
});
