import assert from "node:assert/strict";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { takeReads } from "./sprintSkills238.mts";
import { LiveMatch } from "../trials/sprint238/live.mts";
import { prepare, route } from "../trials/sprint238/transport238.mts";

const league = createLeague({
  ...defaultConfig(),
  seed: 2382317,
  clubs: 8,
  playoffClubs: 4,
  games: 28,
});
const raw = setupFor(league, league.schedule[0]);
const base = new LiveMatch(prepare(raw, { version: 3, players: [] }), true);
const forwards = base.teams.map((team) =>
  team.roster.filter((p) => !p.goalie && !p.back).slice(0, 3),
);
function fixture(side, axis, direction, player) {
  const value = 50 + direction * 10;
  const skill = direction
    ? { kind: "fictional-prior", low: 25, value, high: 75 }
    : { kind: "unknown" };
  const setup = prepare(raw, { version: 3, players: [{ player, skills: { [axis]: skill } }] });
  takeReads();
  const match = new LiveMatch(setup, true);
  const team = match.teams[side],
    foe = match.teams[1 - side];
  const line = forwards[side].map((p) => team.roster.find((q) => q.id === p.id));
  const defender = foe.roster.find((q) => q.id === forwards[1 - side][0].id);
  match.phase = "play";
  match.clock = 5000;
  match.tick = 200;
  match.with = side ? "away" : "home";
  team.ice = line;
  foe.ice = [];
  match.holder = line[0];
  return { match, team, foe, line, defender, dir: match.dir(side) };
}

function place(p, x, y, dir) {
  Object.assign(p, { x: x * dir, y, vx: 0, vy: 0, down: 0 });
}

function offensive(side, direction, inZone, candidate = 2) {
  const axis = "skater.offensiveAwareness";
  const {
    match,
    team,
    line: [passer, first, second],
    dir,
  } = fixture(side, axis, direction, forwards[side][candidate].id);
  const x = inZone ? 48 : 2;
  place(passer, x, 0, dir);
  place(first, x + 12, 12, dir);
  place(second, x + 12, -12, dir);
  Object.assign(match.puck, { x: passer.x, y: passer.y });
  match.rng = () => 0.5;
  assert.equal(match.pass(passer, team, 0), true);
  assert.equal(match.flight.kind, "pass");
  assert.equal(match.flight.from, passer);
  assert.equal(passer.stat.passes, 1);
  const reads = takeReads();
  return {
    receiver:
      match.flight.to === first ? "first" : match.flight.to === second ? "second" : "unexpected",
    calls: reads[axis]?.calls ?? 0,
    changed: reads[axis]?.changed ?? 0,
  };
}

function defensive(side, direction, disruptionRoll, conversionRoll) {
  const axis = "skater.defensiveAwareness";
  const {
    match,
    team,
    foe,
    line: [passer, target],
    defender,
    dir,
  } = fixture(side, axis, direction, forwards[1 - side][0].id);
  team.ice = [passer, target];
  foe.ice = [defender];
  place(passer, 12, 0, dir);
  place(target, 45, 0, dir);
  place(defender, 27, 0, dir);
  Object.assign(match.puck, { x: passer.x, y: passer.y });
  match.rng = () => 0.5;
  match.send(passer, target, team, 0.6);
  const flight = match.flight;
  assert.equal(flight.kind, "pass");
  assert.equal(flight.forced, true);
  Object.assign(match.puck, { x: defender.x, y: defender.y });
  const rolls = [disruptionRoll, conversionRoll];
  match.rng = () => rolls.shift() ?? 0.5;
  match.flyPass(flight);
  const reads = takeReads();
  const events = match.take().events.filter((e) => ["pass", "takeaway"].includes(e.type));
  return {
    puck: match.holder === defender ? "defender" : match.flight === flight ? "in flight" : "loose",
    failedPass: events.some((e) => e.type === "pass" && e.outcome === "failed"),
    takeaways: defender.stat.takeaways,
    calls: reads[axis]?.calls ?? 0,
    changed: reads[axis]?.changed ?? 0,
  };
}

for (const side of [0, 1]) {
  const labels = [-1, 0, 1];
  const inZone = labels.map((direction) => offensive(side, direction, true));
  assert.deepEqual(
    inZone.map((r) => r.receiver),
    ["first", "first", "second"],
  );
  assert.deepEqual(
    inZone.map((r) => [r.calls, r.changed]),
    [
      [2, 1],
      [2, 0],
      [2, 1],
    ],
  );
  const outOfZone = labels.map((direction) => offensive(side, direction, false));
  assert.deepEqual(
    outOfZone.map((r) => [r.receiver, r.calls]),
    [
      ["first", 0],
      ["first", 0],
      ["first", 0],
    ],
  );
  assert.equal(
    offensive(side, 1, true, 0).receiver,
    "first",
    "A prior on the passer is not a receiver prior",
  );

  const disrupted = [-1, 1].map((direction) => defensive(side, direction, 0, 0.17));
  assert.deepEqual(
    disrupted.map((r) => [r.puck, r.failedPass, r.takeaways, r.calls, r.changed]),
    [
      ["loose", true, 0, 1, 1],
      ["defender", true, 1, 1, 1],
    ],
  );
  const untouched = [-1, 1].map((direction) => defensive(side, direction, 0.99, 0.17));
  assert.deepEqual(
    untouched.map((r) => [r.puck, r.failedPass, r.takeaways, r.calls]),
    [
      ["in flight", false, 0, 0],
      ["in flight", false, 0, 0],
    ],
  );
  console.log(
    JSON.stringify({ version: route.info.version, side, inZone, outOfZone, disrupted, untouched }),
  );
}
