import { pathToFileURL } from "node:url";
import { played } from "../src/renderer/engine/curve.mts";
const qualityOnly = process.argv.includes("--quality-checks");
import { createLeague, defaultConfig } from "../src/renderer/sim/franchise/create.mts";
import { setupFor } from "../src/renderer/sim/franchise/lines.mts";
import { liveEngine } from "../src/renderer/sim/engine/liveEngine.mts";
import { strideStep } from "./neutralStride238.mjs";
import * as lab from "./vectorLab238.mjs";
import { digest } from "./realism-moments-169.mjs";
import assert from "node:assert/strict";
const tactics = [
  { forecheck: "2-1-2", neutralZone: "Aggressive gap", entry: "Carry in", coverage: "Man-to-man" },
  { forecheck: "1-3-1", neutralZone: "1-3-1", entry: "Dump and chase", coverage: "Collapse" },
  { forecheck: "2-3", neutralZone: "Left wing lock", entry: "Drop pass", offence: "Net-front" },
  { forecheck: "1-1-3", neutralZone: "1-2-2 trap", coverage: "Hybrid", offence: "Point shots" },
];
const axes = ["speed", "acceleration", "agility"];
const arms = [
  "stock",
  ...[...axes, "combined"].flatMap((a) => [a + "-", a + "+"]),
  "check65",
  "check-",
  "check+",
];
export function setup(l, i) {
  const s = structuredClone(setupFor(l, l.schedule[7 * i]));
  s.seed = 561000 + i;
  s.rules = { playoff: false, injuries: false };
  const plans = [[], [0, 1], [1, 0], i % 8 === 3 ? [2, 3] : [3, 2]][i % 4];
  s.teams.forEach((t, j) => {
    t.adapts = false;
    Object.assign(t.tactics, tactics[plans[j]]);
  });
  return s;
}
export async function game(s, arm, observe) {
  const checking = arm.startsWith("check"),
    sign = arm.endsWith("-") ? -1 : 1;
  const players = s.teams[0].players.filter((p) => p.position !== "G");
  const vector = checking
    ? {
        version: 2,
        players: players.map((p) => {
          const value =
            arm === "check65"
              ? 65
              : Math.min(
                  98,
                  Math.max(
                    2,
                    (qualityOnly ? played(p.ratings, p.position) : p.ratings).defence + 8 * sign,
                  ),
                );
          return {
            player: p.id,
            skills: {
              "skater.stickChecking": {
                kind: "fictional-prior",
                low: Math.max(1, value - 12),
                value,
                high: Math.min(99, value + 12),
              },
            },
          };
        }),
      }
    : undefined;
  const moving = !checking && arm !== "stock";
  const changed = [0, 0, 0];
  let count = 0,
    sum = 0,
    match;
  // Sequential, process-local harness only. The registry and stock class are untouched.
  const proto = lab.LiveMatch.prototype;
  const original = proto.push;
  assert.ok(!Object.hasOwn(proto, "push"));
  proto.push = function (p, top, grip) {
    match = this;
    if (this.phase !== "play" || p.goalie || this.leaving.has(p))
      return original.call(this, p, top, grip);
    if (this.period === 3) {
      count++;
      sum += p.energy;
    }
    if (!moving || p.i !== 0) return original.call(this, p, top, grip);
    const { x, y, vx, vy, tx, ty, goalie, down, effort } = p;
    const axis = arm.startsWith("combined")
      ? Math.abs(vx * (ty - y) - vy * (tx - x)) >
        1e-10 * Math.hypot(vx, vy) * Math.hypot(tx - x, ty - y)
        ? 2
        : Math.hypot(vx, vy) < 0.85 * top * effort
          ? 1
          : 0
      : axes.indexOf(arm.slice(0, -1));
    const next = strideStep(
      { x, y, vx, vy, tx, ty, goalie, down, effort },
      { tick: this.tick, top, grip },
      { skill: "skater." + axes[axis], delta: sign },
    );
    original.call(this, p, top, grip);
    if (p.vx !== next.vx || p.vy !== next.vy) {
      changed[axis]++;
      p.x = next.x;
      p.y = next.y;
      p.vx = next.vx;
      p.vy = next.vy;
    }
  };
  try {
    const g = await lab.play(structuredClone(s), [], vector);
    const [h, a] = match.teams.map((t) => t.t);
    const c = g.contests[0].stick;
    const r = {
      goals: g.rows.filter((x) => x.outcome === "goal").length,
      homeGoals: g.rows.filter((x) => x.outcome === "goal" && x.release.side === 0).length,
      shots: h.shots + a.shots,
      homeShots: h.shots,
      attempts: g.rows.length,
      entries: h.entries + a.entries,
      hits: h.hits + a.hits,
      pim: h.pim + a.pim,
      penalties: g.events.filter((e) => e.type === "penalty").length,
      energy: sum / count,
      ot: Number(match.period > 3),
      tested: c.tested,
      won: c.won,
      failed: g.fouls[0].failed,
      speed: changed[0],
      acceleration: changed[1],
      agility: changed[2],
      post: g.exposure.postHornTicks,
      changes: g.exposure.releaseChanges,
    };
    assert.equal(c.tested - c.won, r.failed);
    assert.equal(g.exposure.differences, 0);
    assert.ok(Object.values(r).every(Number.isFinite));
    for (let j = 1; j <= 3; j++)
      r["period" + j] = g.rows.filter((x) => x.outcome === "goal" && x.release.period === j).length;
    observe?.(g);
    return { hash: digest(g), r };
  } finally {
    delete proto.push;
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await lab.engine();
  for (let l = 0; l < 6; l++) {
    const league = createLeague({ ...defaultConfig(), seed: 631 + l });
    for (let j = 0; j < 4; j++) {
      const i = l * 4 + j,
        s = setup(league, i);
      for (const arm of arms) {
        if (qualityOnly && arm !== "check-" && arm !== "check+") continue;
        const out = await game(s, arm);
        if (i === 0) {
          assert.deepEqual(await game(JSON.parse(JSON.stringify(s)), arm), out);
          if (arm === "stock") {
            const session = await liveEngine.open(structuredClone(s), []);
            const b = await session.advance(Infinity);
            assert.equal(digest({ ...b, score: session.report().score }), out.hash);
            session.close();
          }
        }
        console.log(JSON.stringify({ i, arm, ...out, qualityOnly }));
      }
    }
  }
}
