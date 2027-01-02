import assert from "node:assert/strict";
import { stage } from "./stage.mjs";
import { route } from "./play.mjs";
import { netView } from "../../src/renderer/engine/rules.mts";

assert.equal(route.info.version, "0.36.0-lab.span8-533291db50f32d0c");
// Direct mechanism probe, no new player grades. Count releases, not goals.
// Uniform quantiles cover the miss threshold with all subsequent draws fixed.
for (const end of [0, 1]) {
  const m = stage(),
    t = m.teams[end],
    foe = m.teams[1 - end],
    p = t.ice[0],
    d = m.dir(end),
    old = p.r.bind(p);
  foe.ice = [];
  t.ice = [p];
  foe.pulled = false;
  m.clock = 5000;
  m.tick = 200;
  m.phase = "play";
  Object.assign(p, { x: 49 * d, y: 0, vx: 0, vy: 0, down: 0 });
  Object.assign(foe.goalie, { x: 86 * d, y: 0 });
  for (const type of ["Wrist shot", "Snap shot", "Slap shot"]) {
    function onTarget(skill, broad, key = type.split(" ")[0].toLowerCase() + "Accuracy") {
      p.r = (k) => (k === "shooting" ? broad : old(k));
      m.labDelta = (q, k) => (q === p && k === key ? (skill - 50) / 25 : 0);
      let n = 0;
      for (let j = 0; j < 2000; j++) {
        let first = true;
        m.rng = () => {
          if (!first) return 0.8;
          first = false;
          return (j + 0.5) / 2000;
        };
        Object.assign(m.puck, { x: p.x, y: 0 });
        m.holder = p;
        m.rebound = 0;
        m.fire(p, t, type, 0, netView(p, d), false);
        assert.ok(["missed", "pending"].includes(m.flight.outcome));
        n += Number(m.flight.outcome === "pending");
      }
      return n;
    }
    const specific = [40, 50, 60].map((k) => onTarget(k, 75));
    const legacy = [65, 75, 85].map((k) => onTarget(50, k));
    for (const r of [specific, legacy]) assert.ok(r[0] < r[1] && r[1] < r[2]);
    assert.equal(specific[1], legacy[1]);
    const unrelated = type === "Slap shot" ? "wristAccuracy" : "slapAccuracy";
    assert.equal(onTarget(40, 75, unrelated), onTarget(60, 75, unrelated));
    console.log(end, type, specific, legacy);
  }
}
