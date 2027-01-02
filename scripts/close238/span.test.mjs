// What span8 changes and what it must leave alone. The causal ones fail on cue7.
// node scripts/sprintBuild238.mjs --span; node --test scripts/close238/span.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { shot, stage } from "./stage.mjs";

const m = stage(),
  ends = [0, 1];
// A keeper on his angle sees these at the given height and distance from his middle.
const upright = { out: 50, depth: 2.5 },
  down = { out: 7, depth: 2.5 };
const at = (place, side, height, o = {}) => {
  const u = 1 - place.depth / place.out;
  return shot(m, { ...place, target: side / u, height: height / u, ...o });
};

test("causal: shoulders are high when he stands and low when he is down", () => {
  for (const end of ends) {
    // No use of the limbs: misread so far that they never help.
    assert.ok(at(upright, 0.6, 3.6, { end, misread: 99 }).saved);
    assert.ok(!at(down, 0.6, 3.6, { end, misread: 99 }).saved);
  }
});
test("causal: a standing keeper with time reaches the top corner, one who is down does not", () => {
  for (const end of ends)
    for (const side of [-1.7, 1.7]) {
      assert.ok(at(upright, side, 3.6, { end }).saved);
      assert.ok(!at(down, side, 3.6, { end }).saved);
    }
});
test("causal: standing still he is not as wide along the ice as in a butterfly", () => {
  for (const end of ends) {
    assert.ok(!at(upright, 1.8, 0.4, { end, misread: 99 }).saved);
    assert.ok(at(down, 1.8, 0.4, { end, misread: 99 }).saved);
  }
});
test("causal: going down and stretching end at the same width", () => {
  // The reach itself: from close by the puck crosses him at an angle.
  const [a, b] = [upright, down].map((p) => at(p, 1.2, 0.4).reach);
  assert.ok(Math.abs(a - b) < 1e-9, a + " " + b);
});
test("causal: more of a screen never helps, on 4,000 targets, both nets", () => {
  for (const end of ends)
    for (const out of [10, 14, 16, 18, 20, 22, 25, 30]) {
      let last = Infinity;
      for (let c = 0; c <= 20; c++) {
        let n = 0;
        for (let i = 1; i <= 4000; i++)
          n += +shot(m, {
            out,
            end,
            cover: c / 20,
            target: (((i * 0.7548776662466927) % 1) - 0.5) * 5.7,
            height: 0.1 + ((i * 0.5698402909980532) % 1) * 3.8,
          }).saved;
        assert.ok(n <= last, `${out} ft, screen ${c / 20}: ${last} to ${n}`);
        last = n;
      }
    }
});
test("only the contact shape and the read error differ from cue7", async () => {
  const { span } = await import("./span.mjs");
  const lines = [
    "const wrong=x*0.024439*(1-.4*y);",
    "let gap=separation, reach=1.85+.75*block+move+grade;",
    "} else if(separation<=.85+.5*block && z<=3.3-drop || separation<=.45 && z<=4.2-drop){ gap=0; reach=1; }",
    "gap=Math.hypot(separation-1.35,z-2);",
  ];
  const other = ["delay", "observe238", "tend", "rng()", "const block=", "const move="];
  const before = [...other, ...lines],
    after = span(before.join("\n")).split("\n");
  assert.equal(after.length, before.length);
  after.forEach((l, i) => assert.equal(l === before[i], i < other.length));
  const text = readFileSync(new URL("./span.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(text, /rng|goalChance|overall|goaltending|xg|a\.type|Slap|One-timer/i);
});
