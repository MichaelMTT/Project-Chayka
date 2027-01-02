import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { LiveMatch as Stock } from "../src/renderer/engine/live.mts";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { patchGoalie } from "./sprintGoalie238.mjs";

const base = new URL("../src/renderer/engine/live.mts", import.meta.url);
const variant = base.href + "?goalie-contexts";
const source = patchGoalie(readFileSync(base, "utf8").replaceAll("\r\n", "\n"));
const hook = registerHooks({
  load(url, context, next) {
    return url === variant
      ? { source, format: "module-typescript", shortCircuit: true }
      : next(url, context);
  },
});
const { LiveMatch: Candidate } = await import(variant);
hook.deregister();

const league = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, games: 28, seed: 77 });
const setup = setupFor(league, league.schedule[0]);
function fixture(Engine, skill, delta) {
  const match = new Engine(structuredClone(setup), true);
  const team = match.teams[0];
  const goalie = team.goalie;
  const shooter = match.teams[1].ice[0];
  const calls = [];
  match.labDelta = (skater, key) => {
    if (skater === goalie) calls.push(key);
    return skater === goalie && key === skill ? delta : 0;
  };
  match.phase = "play";
  match.tick = 50;
  match.go(goalie, goalie.x, goalie.y, 1);
  return { match, team, goalie, shooter, calls };
}
function save(rise, side, key, delta, Engine = Candidate) {
  const f = fixture(Engine, key, delta);
  const { match, goalie, shooter } = f;
  const stockHold =
    0.31 + 0.11 + (goalie.r("goaltending") + goalie.a("smother") * 1.3 - 75) * 0.003;
  const roll = key === "blocker" || key === "recovery" ? 0.85 : stockHold + 0.012;
  let draws = 0;
  match.rng = () => {
    draws++;
    return roll;
  };
  match.nearest = () => [shooter, 10];
  match.maybeHurt = () => {};
  match.emit = () => {};
  match.whistle = () => {
    match.phase = "dead";
  };
  const y = goalie.y + side * match.dir(0);
  match.flyShot({
    by: shooter,
    keeper: goalie,
    kind: "shot",
    type: "Wrist shot",
    xg: 0.1,
    outcome: "saved",
    from: { x: goalie.x + 15, y },
    to: { x: goalie.x, y },
    start: 40,
    end: 50,
    rise,
  });
  return { ...f, state: [match.phase, match.puck.vx, match.puck.vy, draws, goalie.stat.sa] };
}
for (const [rise, side, skill] of [
  [0.8, 0.2, "lowCoverage"],
  [3.2, 1.8, "glove"],
  [3.2, -1.8, "blocker"],
]) {
  const neutral = save(rise, side, skill, 0);
  assert.deepEqual(neutral.state, save(rise, side, skill, 0, Stock).state);
  assert.ok(neutral.calls.includes(skill));
  const stronger = save(rise, side, skill, 1);
  const weaker = save(rise, side, skill, -1);
  if (skill === "blocker") {
    assert.ok(Math.abs(stronger.state[2]) > Math.abs(neutral.state[2]));
    assert.ok(Math.abs(weaker.state[2]) < Math.abs(neutral.state[2]));
  } else {
    assert.equal(stronger.state[0], "dead");
    assert.equal(weaker.state[0], "play");
  }
  assert.equal(stronger.state.at(-1), neutral.state.at(-1));
}
assert.ok(!save(0.8, 1.8, "glove", 1).calls.includes("glove"));
assert.ok(!save(3.2, 1.8, "blocker", 1).calls.includes("blocker"));
assert.ok(!save(0.8, 1.8, "lowCoverage", 1).calls.includes("lowCoverage"));

function move(skill, delta, Engine = Candidate, toi = 3000) {
  const f =
    skill === "recovery" ? save(0.8, 0.2, skill, delta, Engine) : fixture(Engine, skill, delta);
  const { match, goalie, calls } = f;
  goalie.stat.toi = toi;
  match.holder = null;
  match.go(goalie, goalie.x, goalie.y + 1.3, 1);
  match.skate();
  return { vy: goalie.vy, calls };
}
for (const skill of ["recovery", "endurance"]) {
  const neutral = move(skill, 0);
  assert.equal(neutral.vy, move(skill, 0, Stock).vy);
  assert.ok(neutral.calls.includes(skill));
  assert.ok(move(skill, 1).vy > neutral.vy, skill);
  assert.ok(move(skill, -1).vy < neutral.vy, skill);
}
assert.ok(!move("endurance", 1, Candidate, 600).calls.includes("endurance"));
function pressured(delta, Engine = Candidate, period = 3) {
  const { match, goalie, team, shooter, calls } = fixture(Engine, "composure", delta);
  const direction = match.dir(team.i);
  goalie.x = -82 * direction;
  match.puck.x = goalie.x;
  match.puck.y = goalie.y;
  match.clock = 300;
  match.period = period;
  match.rng = () => 0.01;
  match.nearest = (i) => (i === team.i ? [team.ice[0], 8] : [shooter, 16.5]);
  match.whistle = () => {
    match.phase = "dead";
  };
  match.flip = () => {};
  match.goalieHandles(5);
  return { phase: match.phase, calls };
}
assert.equal(pressured(0).phase, pressured(0, Stock).phase);
assert.equal(pressured(1).phase, "dead");
assert.equal(pressured(-1).phase, "play");
assert.ok(!pressured(1, Candidate, 2).calls.includes("composure"));
console.log("Six goalie contexts verified against neutral stock and controlled interventions.");
