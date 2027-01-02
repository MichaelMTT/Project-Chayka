// #371: inert diagnostic hook and fixed-posture control in a separate process.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
const url = new URL("../../trials/sprint238/live.mts", import.meta.url);
const src = readFileSync(url, "utf8");
const anchor = "const block=1-clamp(ready*9,0,1);";
assert.equal(src.split(anchor).length, 2);
const fixed = process.argv.includes("--fixed");
const hook = registerHooks({
  load(u, c, next) {
    return u === url.href
      ? {
          format: "module-typescript",
          shortCircuit: true,
          source: src.replace(
            anchor,
            (fixed ? "const block=.6;" : anchor) + " this.testPosture=block;",
          ),
        }
      : next(u, c);
  },
});
const { stage } = await import("./stage.mjs");
const { count } = await import("./jump.mjs");
hook.deregister();
for (const end of [0, 1]) {
  const m = stage(),
    d = m.dir(end),
    t = m.teams[end],
    foe = m.teams[1 - end],
    g = foe.goalie,
    p = t.ice[0];
  const outs = [14.69, 14.71];
  for (const out of [...outs, 40]) {
    const flags = [];
    for (const kind of ["clear", "flash", "lateReveal", "outside", "blocked", "miss", "tip"]) {
      for (const sign of [-1, 1]) {
        for (const q of [...t.ice, ...foe.ice]) Object.assign(q, { x: 0, y: 40, down: 0 });
        m.tick = 500;
        m.clock = 10000;
        m.rebound = 0;
        m.holder = p;
        Object.assign(p, { x: (89 - out) * d, y: 0 });
        Object.assign(m.puck, { x: p.x, y: 0 });
        Object.assign(g, { x: 86.5 * d, y: 0, vx: 0, vy: 0 });
        const q = kind === "blocked" ? foe.ice[0] : t.ice[1];
        const screen = ["flash", "lateReveal"].includes(kind);
        if (screen || kind === "outside" || kind === "blocked")
          Object.assign(q, { x: (89 - out * 0.4) * d, y: kind === "outside" ? 7 : 0 });
        m.rng = () => (kind === "blocked" || kind === "miss" ? 0 : 0.99);
        m.fire(p, t, kind === "tip" ? "Tip" : "Wrist shot", 0, { distance: out, angle: 0 }, false);
        const a = m.flight;
        if (kind === "blocked" || kind === "miss") {
          assert.equal(a.outcome, kind === "blocked" ? "blocked" : "missed");
          continue;
        }
        assert.equal(a.outcome, "pending");
        if (kind === "tip") {
          assert.equal(a.type, "Tip");
          continue;
        }
        assert.equal(a.cover > 0, screen);
        // Synthetic identical pre-release cues and full flash occlusion. No aim RNG difference.
        a.cover = +screen;
        a.screened = screen;
        a.read = 0;
        a.to.y = d * sign * 2.8;
        a.rise = 2;
        a.seconds = Math.hypot(out, 2.8) / 98;
        a.end = a.start + Math.round(10 * a.seconds);
        delete a.previous;
        const h = m.plane(a, g);
        let first = null,
          command = null;
        const reveal = kind === "lateReveal" ? 0.3 : screen ? 0.1 : 0;
        m.go = (who, x, y) => {
          if (who === g && Math.abs(y) > 1e-6 && first === null) {
            first = (m.tick - a.start) / 10;
            command = Math.sign(y * d);
          }
        };
        for (m.tick = a.start; m.tick <= a.end; m.tick++) {
          if ((m.tick - a.start) / 10 >= reveal) q.y = 40;
          m.tend(foe, -d);
        }
        assert.equal(command, sign);
        flags.push([
          kind,
          sign,
          reveal,
          m.delay(a, g),
          first,
          +(h.u * a.seconds).toFixed(5),
          h.saved,
          +m.testPosture.toFixed(5),
        ]);
      }
    }
    console.log(end, out, JSON.stringify(flags));
  }
  for (const screened of [false, true]) {
    const saved = outs.map((out) => count(m, out, { screened }));
    assert.equal(saved[0], saved[1]);
    console.log({ end, screened, saved, fixed });
  }
}

for (const period of [2, 3])
  for (const delta of [-0.4, 0.4]) {
    const m = stage(),
      t = m.teams[0],
      g = t.goalie;
    g.x = -82 * m.dir(0);
    Object.assign(m.puck, { x: g.x, y: g.y });
    m.period = period;
    m.clock = 300;
    m.rng = () => 0.01;
    m.labDelta = (p, k) => (p === g && k === "composure" ? delta : 0);
    m.nearest = (i) => (i === 0 ? [t.ice[0], 8] : [m.teams[1].ice[0], 16.5]);
    m.whistle = () => {
      m.phase = "dead";
    };
    m.flip = () => {};
    m.goalieHandles(5);
    assert.equal(m.phase, period === 3 && delta > 0 ? "dead" : "play");
  }
