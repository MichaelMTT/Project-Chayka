import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { netView, goalChance } from "../src/renderer/engine/rules.mts";
import { synthetic, takeReads } from "./sprintSkills238.mts";
import { LiveMatch } from "../trials/sprint238/live.mts";
import { prepare, route } from "../trials/sprint238/transport238.mts";

const draw204 = route.info.version === "0.36.0-lab.draw204-9c1b65ecd851b8d9";
const axes = ["netFront", "composure", "snapAccuracy", "slapAccuracy", "slapPower"];
const seed = 2385711;
function variant(setup, axis, direction) {
  return prepare(
    setup,
    synthetic(setup, {
      seed,
      arm: "single",
      key: "skater." + axis,
      direction,
    }),
  );
}

function setupAt(n) {
  const l = createLeague({
    ...defaultConfig(),
    seed: seed + n,
    clubs: 8,
    playoffClubs: 4,
    games: 28,
  });
  const setup = setupFor(l, l.schedule[(n * 17) % l.schedule.length]);
  setup.seed = seed + n * 331;
  return setup;
}

// Construct identical release contexts and vary only the supplied skill prior.
// Scripted RNG selects a boundary the ordinary fresh games may never sample.
const setup = setupAt(0);
function local(axis, direction, options) {
  const game = new LiveMatch(variant(setup, axis, direction), false);
  const [team, other] = game.teams;
  const [p, screen] = team.roster.filter((entry) => !entry.goalie);
  const d = game.dir(0);
  game.tick = 200;
  game.clock = 5000;
  game.phase = "play";
  game.holder = p;
  Object.assign(p, { x: (options.x ?? 49) * d, y: 0, vx: 0, vy: 0, down: 0 });
  Object.assign(screen, { x: 81 * d, y: 0, down: 0 });
  Object.assign(game.puck, { x: p.x, y: p.y });
  Object.assign(other.goalie, { x: 86 * d, y: 0 });
  other.ice = [];
  other.pulled = false;
  team.ice = [p, screen];
  team.tactics.offence = "Net-front";
  const view = netView(p, d);
  const press = options.press ?? 0;
  const type = options.type ?? "Wrist shot";
  const wide = Math.min(
    0.55,
    Math.max(0.12, 0.285 + view.distance * 0.0022 + press * 0.09 - (p.r("shooting") - 75) * 0.003),
  );
  const physical = draw204 || route.info.version === "0.36.0-lab.span8-533291db50f32d0c";
  const boundary = physical
    ? wide * (1 - goalChance({ distance: view.distance, angle: view.angle }))
    : wide;
  const rolls = options.screen
    ? [0.06]
    : [...(physical ? [] : [0.99]), options.power ? 0.99 : boundary];
  game.rng = () => rolls.shift() ?? 0.99;
  if (options.screen) game.shoot(p, team, press, false);
  else game.fire(p, team, type, press, view, false);
  const f = game.flight;
  return f.kind === "pass"
    ? { tip: f.tip === true }
    : {
        tip: false,
        type: f.type,
        outcome: f.outcome,
        ticks: f.end - f.start,
        to: f.to,
        xg: f.xg,
      };
}

const pair = (axis, options) => [-1, 1].map((direction) => local(axis, direction, options));
const localCases = {
  netFront: pair("netFront", { screen: true }),
  composure: pair("composure", { press: 0.75 }),
  wristAccuracy: pair("wristAccuracy", { type: "Wrist shot" }),
  snapAccuracy: pair("snapAccuracy", { type: "Snap shot" }),
  slapAccuracy: pair("slapAccuracy", { type: "Slap shot" }),
};
assert.deepEqual(
  localCases.netFront.map((v) => v.tip),
  draw204 || /lab\.(combined|reads|contact|span8-533291db50f32d0c)/.test(route.info.version)
    ? [false, false]
    : [false, true],
);
for (const axis of ["composure", "wristAccuracy", "snapAccuracy", "slapAccuracy"]) {
  assert.deepEqual(
    localCases[axis].map((v) => v.outcome),
    [
      "missed",
      draw204 || route.info.version === "0.36.0-lab.span8-533291db50f32d0c" ? "pending" : "saved",
    ],
  );
  assert.equal(localCases[axis][0].xg, localCases[axis][1].xg);
}
for (const axis of ["snapAccuracy", "slapAccuracy"]) {
  const [a, b] = pair(axis, { type: "Wrist shot" });
  assert.deepEqual(a, b);
}
assert.deepEqual(...pair("composure", { press: 0 }));
for (let x = 22; x < 70; x++) {
  const [low, high] = pair("slapPower", { type: "Slap shot", x, power: true });
  if (low.ticks === high.ticks) continue;
  assert.equal(low.ticks, high.ticks + 1);
  assert.deepEqual({ ...low, ticks: 0 }, { ...high, ticks: 0 });
  localCases.slapPower = { x, low, high };
  break;
}
assert.ok(localCases.slapPower);
console.log(JSON.stringify({ version: route.info.version, localCases }));

if (draw204) {
  const { cases, stage, shot } = await import("./close238/stage.mjs");
  const goalie = stage();
  let gain = 0,
    affected = 0;
  for (const c of cases()) {
    const [lo, hi] = [40, 60].map((lowCoverage) =>
      shot(goalie, { ...c, cover: +c.screened, misread: 0.5, grades: { lowCoverage } }),
    );
    assert.ok(+hi.saved >= +lo.saved);
    if (lo.saved !== hi.saved) {
      assert.equal(lo.key, "lowCoverage");
      gain++;
    }
  }
  assert.ok(gain > 0);
  for (let x = 22; x < 70; x++) {
    const [lo, hi] = pair("snapPower", { type: "Snap shot", x, power: true });
    assert.ok(hi.ticks <= lo.ticks);
    assert.deepEqual({ ...lo, ticks: 0 }, { ...hi, ticks: 0 });
    if (hi.ticks < lo.ticks) affected++;
  }
  assert.ok(affected > 0);
  console.log({ gain, affected });
  const s = setup;
  // Rare late tied cover choice. The shot has already been stopped or is loose.
  for (const period of [1, 3]) {
    for (const direction of [-1, 1]) {
      const vector = synthetic(s, { seed, arm: "single", key: "goalie.composure", direction });
      const m = new LiveMatch(prepare(s, vector), false),
        team = m.teams[0],
        g = team.goalie;
      m.phase = "play";
      m.period = period;
      m.clock = 300;
      m.holder = null;
      g.x = m.puck.x = -82 * m.dir(0);
      m.puck.y = g.y;
      m.rng = () => 0.01;
      m.nearest = (i) => (i === 0 ? [team.ice[0], 8] : [m.teams[1].ice[0], 16.5]);
      let stopped = false;
      m.whistle = () => {
        stopped = true;
      };
      m.goalieHandles(5);
      assert.equal(stopped, period === 3 && direction === 1);
    }
  }

  console.log("Late cover decision and first-period control passed");
}
// Observe the real fresh-game release methods without changing their inputs or consuming RNG.
let trace;
const proto = LiveMatch.prototype;
const fire = proto.fire;
const shoot = proto.shoot;
proto.fire = function (p, team, type, press, view, breakaway) {
  const result = fire.call(this, p, team, type, press, view, breakaway);
  if (trace && p.i === 0) {
    const f = this.flight;
    if (f?.kind === "shot" && f.start === this.tick && f.by === p)
      trace.push({
        tick: this.tick,
        id: p.id,
        type,
        press,
        outcome: f.outcome,
        ticks: f.end - f.start,
      });
  }
  return result;
};
proto.shoot = function (p, team, press, oneTimer) {
  const d = this.dir(p.i);
  const screened =
    !oneTimer &&
    !this.teams[1 - p.i].pulled &&
    netView(p, d).distance > 32 &&
    team.ice.some(
      (q) => q !== p && q.down <= this.tick && netView(q, d).distance < 14 && q.x * d < 88,
    );
  const result = shoot.call(this, p, team, press, oneTimer);
  if (trace && p.i === 0 && screened)
    trace.push({ tick: this.tick, id: p.id, type: "Screen", outcome: this.flight?.tip === true });
  return result;
};
const hash = (r) =>
  createHash("sha256")
    .update(JSON.stringify({ ...r, engine: null }))
    .digest("hex");
function relevant(axis, row) {
  if (axis === "netFront") return row.type === "Screen";
  if (axis === "composure") return row.type !== "Screen" && row.press > 0;
  return row.type === (axis === "snapAccuracy" ? "Snap shot" : "Slap shot");
}
try {
  assert.ok(Number.isInteger(Number(process.argv[2] ?? 4)));
  for (const axis of axes) {
    const rows = [];
    for (let n = 1; n <= Number(process.argv[2] ?? 4); n++) {
      const input = setupAt(n);
      const variants = [];
      for (const direction of [-1, 1]) {
        trace = [];
        takeReads();
        const r = await route.result(variant(input, axis, direction), []);
        const reads = Object.entries(takeReads()).filter(([, row]) => row.changed);
        assert.ok(reads.every(([key]) => key === "skater." + axis));
        variants.push({
          hash: hash(r),
          score: r.score,
          observed: trace.filter((row) => relevant(axis, row)),
          reads: reads[0]?.[1].changed ?? 0,
        });
      }
      const [low, high] = variants;
      const different = low.observed.findIndex(
        (row, i) => JSON.stringify(row) !== JSON.stringify(high.observed[i]),
      );
      const a = low.observed[different],
        b = high.observed[different];
      const sameEvent = a?.tick === b?.tick && a?.id === b?.id && a?.type === b?.type && !!a;
      rows.push({
        seed: input.seed,
        changedReport: low.hash !== high.hash,
        score: [low.score, high.score],
        reads: [low.reads, high.reads],
        observed: [low.observed.length, high.observed.length],
        firstAlignedChange: sameEvent
          ? [a.tick, a.type, a.outcome, b.outcome, a.ticks, b.ticks]
          : null,
      });
    }
    console.log(JSON.stringify({ axis, rows }));
  }
} finally {
  proto.fire = fire;
  proto.shoot = shoot;
}
